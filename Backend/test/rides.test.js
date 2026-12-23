// Runs the real API against a throwaway MongoDB, with a fake map service.
// Usage: npm test
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { io: connect } = require('socket.io-client');

process.env.JWT_SECRET = 'test-secret';

const pickup = { address: 'Connaught Place, Delhi', lat: 28.6315, lng: 77.2167 };
const destination = { address: 'India Gate, Delhi', lat: 28.6129, lng: 77.2295 };

let mongo, server, maps, base, ridemodel, captainmodel, rideservice, config;
let mapsDown = false;
let count = 0;
const sockets = [];

const listen = (s) => new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${s.address().port}`)));

async function api(method, path, { token, body } = {}) {
    const res = await fetch(base + path, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
        body: body && JSON.stringify(body),
    });
    const text = await res.text();
    let data = text;
    try { data = JSON.parse(text); } catch { /* plain text */ }
    return { status: res.status, data };
}

async function newUser() {
    const { status, data } = await api('POST', '/users/register', {
        body: { fullname: { firstname: 'Asha', lastname: 'Rao' }, email: `u${++count}@test.com`, password: 'secret1' },
    });
    assert.equal(status, 201);
    return data.token;
}

async function newCaptain({ vehicleType = 'car', online = true, at = pickup } = {}) {
    const { status, data } = await api('POST', '/captain/register', {
        body: {
            fullname: { firstname: 'Vikram', lastname: 'Singh' }, email: `c${++count}@test.com`, password: 'secret1',
            vehicle: { color: 'White', plate: 'DL01AB1234', capacity: 4, vehicleType },
        },
    });
    assert.equal(status, 201);
    if (online) {
        const res = await api('PATCH', '/captain/status', { token: data.token, body: { status: 'active', lat: at.lat, lng: at.lng } });
        assert.equal(res.status, 200);
    }
    return data.token;
}

const book = (token, vehicleType = 'car') =>
    api('POST', '/rides', { token, body: { pickup, destination, vehicleType } });

async function acceptedRide() {
    const user = await newUser();
    const captain = await newCaptain();
    const { data } = await book(user);
    const id = data.ride._id;
    assert.equal((await api('POST', `/captain/rides/${id}/accept`, { token: captain })).status, 200);
    const otp = (await api('GET', '/rides/current', { token: user })).data.ride.otp;
    return { user, captain, id, otp };
}

async function listener(token, role) {
    const socket = connect(base, { auth: { token, role }, transports: ['websocket'], reconnection: false });
    sockets.push(socket);
    await new Promise((ok, fail) => { socket.on('connect', ok); socket.on('connect_error', fail); });
    return { next: (event) => new Promise((ok, fail) => {
        const timer = setTimeout(() => fail(new Error(`No ${event} event`)), 2000);
        socket.once(event, (data) => { clearTimeout(timer); ok(data); });
    }) };
}

before(async () => {
    maps = http.createServer((req, res) => {
        if (mapsDown) { res.statusCode = 500; return res.end(); }
        res.setHeader('Content-Type', 'application/json');
        if (req.url.startsWith('/route')) {
            return res.end(JSON.stringify({ routes: [{ distance: 5000, duration: 600, geometry: { coordinates: [[77.2167, 28.6315], [77.2295, 28.6129]] } }] }));
        }
        res.end(JSON.stringify({ features: [{ properties: { name: 'India Gate', city: 'Delhi' }, geometry: { coordinates: [77.2295, 28.6129] } }] }));
    });
    process.env.GEOCODER_URL = process.env.ROUTER_URL = await listen(maps);

    mongo = await MongoMemoryServer.create();
    process.env.DB_CONNECT = mongo.getUri('hitchhive-test');

    const app = require('../app');
    ridemodel = require('../models/ride.model');
    captainmodel = require('../models/captain.model');
    rideservice = require('../service/ride.service');
    config = require('../config/ride.config');
    await ridemodel.init();
    server = http.createServer(app);
    require('../socket').initsocket(server);
    base = await listen(server);
});

beforeEach(async () => {
    mapsDown = false;
    await ridemodel.deleteMany({});
    await captainmodel.deleteMany({});
});

after(async () => {
    sockets.forEach((s) => s.close());
    server.close();
    maps.close();
    await mongoose.disconnect();
    await mongo.stop();
});

test('duplicate or invalid signups are refused without crashing the server', async () => {
    const body = { fullname: { firstname: 'Asha', lastname: 'Rao' }, email: 'same@test.com', password: 'secret1' };
    assert.equal((await api('POST', '/users/register', { body })).status, 201);
    assert.equal((await api('POST', '/users/register', { body })).status, 400);
    const short = { ...body, email: 'short@test.com', fullname: { firstname: 'Asha', lastname: 'Li' } };
    assert.equal((await api('POST', '/users/register', { body: short })).status, 400);
    assert.equal((await api('GET', '/')).status, 200);
});

test('login works and never returns the password hash', async () => {
    await newUser();
    const { status, data } = await api('POST', '/users/login', { body: { email: `u${count}@test.com`, password: 'secret1' } });
    assert.equal(status, 200);
    assert.equal(data.user.password, undefined);
    assert.equal((await api('GET', '/users/profile', { token: data.token })).status, 200);
});

test('fares are estimated for every vehicle', async () => {
    const { status, data } = await api('POST', '/rides/estimate', { token: await newUser(), body: { pickup, destination } });
    assert.equal(status, 200);
    // 5 km and 10 minutes
    assert.deepEqual(data.fares, { bike: 70, auto: 105, car: 150 });
});

test('a full ride: book, accept, code, complete, rate', async () => {
    const user = await newUser();
    const captain = await newCaptain();
    const userSocket = await listener(user, 'user');
    const captainSocket = await listener(captain, 'captain');

    const offer = captainSocket.next('ride:new');
    const booked = await book(user);
    assert.equal(booked.status, 201);
    assert.equal(booked.data.ride.otp, undefined);
    const id = booked.data.ride._id;
    assert.equal((await offer)._id, id);
    assert.equal((await api('GET', '/captain/rides/available', { token: captain })).data.rides.length, 1);

    const update = userSocket.next('ride:update');
    const accepted = await api('POST', `/captain/rides/${id}/accept`, { token: captain });
    assert.equal(accepted.status, 200);
    assert.equal(accepted.data.ride.otp, undefined, 'the captain must not see the code');
    const { otp, captain: shown, status } = await update;
    assert.equal(status, 'accepted');
    assert.match(otp, /^\d{4}$/);
    assert.equal(shown.vehicle.plate, 'DL01AB1234');

    const moved = userSocket.next('captain:location');
    await api('PATCH', '/captain/location', { token: captain, body: { lat: 28.62, lng: 77.22 } });
    assert.equal((await moved).lat, 28.62);

    const wrong = otp === '0000' ? '1111' : '0000';
    assert.equal((await api('POST', `/captain/rides/${id}/start`, { token: captain, body: { otp: wrong } })).status, 400);
    assert.equal((await api('POST', `/captain/rides/${id}/complete`, { token: captain })).status, 409);
    assert.equal((await api('POST', `/captain/rides/${id}/start`, { token: captain, body: { otp } })).status, 200);
    assert.equal((await api('POST', `/rides/${id}/cancel`, { token: user })).status, 409);
    assert.equal((await api('POST', `/captain/rides/${id}/complete`, { token: captain })).status, 200);

    assert.equal((await api('POST', `/rides/${id}/rate`, { token: user, body: { rating: 4 } })).status, 200);
    assert.equal((await api('POST', `/rides/${id}/rate`, { token: user, body: { rating: 1 } })).status, 409);

    const stats = (await api('GET', '/captain/stats', { token: captain })).data;
    assert.deepEqual(stats, { earnings: 150, rides: 1, rating: { average: 4, count: 1 } });
    assert.equal((await api('GET', '/rides/history', { token: user })).data.rides.length, 1);
    assert.equal((await api('GET', '/captain/rides/history', { token: captain })).data.rides.length, 1);
});

test('only one captain can accept a ride', async () => {
    const user = await newUser();
    const captains = await Promise.all([newCaptain(), newCaptain(), newCaptain(), newCaptain()]);
    const { data } = await book(user);
    const results = await Promise.all(captains.map((token) => api('POST', `/captain/rides/${data.ride._id}/accept`, { token })));
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409, 409, 409]);
});

test('a user cannot book twice and a captain cannot hold two rides', async () => {
    const user = await newUser();
    const twice = await Promise.all([book(user), book(user)]);
    assert.deepEqual(twice.map((r) => r.status).sort(), [201, 409]);

    const captain = await newCaptain();
    const first = twice.find((r) => r.status === 201).data.ride._id;
    const second = (await book(await newUser())).data.ride._id;
    const both = await Promise.all([first, second].map((id) => api('POST', `/captain/rides/${id}/accept`, { token: captain })));
    assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
});

test('captains only see rides that are near and match their vehicle', async () => {
    await book(await newUser(), 'car');
    const seen = async (options) =>
        (await api('GET', '/captain/rides/available', { token: await newCaptain(options) })).data.rides.length;
    assert.equal(await seen(), 1);
    assert.equal(await seen({ vehicleType: 'bike' }), 0);
    assert.equal(await seen({ online: false }), 0);
    assert.equal(await seen({ at: { lat: 19.07, lng: 72.87 } }), 0);
});

test('when a captain backs out, the rider returns to searching', async () => {
    const { user, captain, id } = await acceptedRide();
    assert.equal((await api('PATCH', '/captain/status', { token: captain, body: { status: 'inactive' } })).status, 409);
    assert.equal((await api('POST', `/captain/rides/${id}/cancel`, { token: captain })).status, 204);
    const { ride } = (await api('GET', '/rides/current', { token: user })).data;
    assert.equal(ride.status, 'requested');
    assert.equal(ride.captain, undefined);
    assert.equal((await api('GET', '/captain/rides/available', { token: captain })).data.rides.length, 0);
    assert.equal((await api('POST', `/captain/rides/${id}/accept`, { token: await newCaptain() })).status, 200);
});

test('a user can cancel before the trip starts and book again', async () => {
    const { user, id } = await acceptedRide();
    assert.equal((await api('POST', `/rides/${id}/cancel`, { token: user })).status, 200);
    assert.equal((await book(user)).status, 201);
});

test('guessing the ride code is blocked after five tries', async () => {
    const { captain, id, otp } = await acceptedRide();
    const wrong = otp === '0000' ? '1111' : '0000';
    for (let i = 0; i < 5; i++) {
        assert.equal((await api('POST', `/captain/rides/${id}/start`, { token: captain, body: { otp: wrong } })).status, 400);
    }
    assert.equal((await api('POST', `/captain/rides/${id}/start`, { token: captain, body: { otp } })).status, 429);
});

test('requests nobody accepts expire', async () => {
    const user = await newUser();
    const { data } = await book(user);
    await ridemodel.updateOne({ _id: data.ride._id }, { requestedAt: new Date(Date.now() - config.requestTimeoutMs - 1000) });
    assert.equal((await api('POST', `/captain/rides/${data.ride._id}/accept`, { token: await newCaptain() })).status, 409);
    await rideservice.expireOldRides();
    assert.equal((await api('GET', '/rides/current', { token: user })).data.ride, null);
    assert.equal((await book(user)).status, 201);
});

test("people cannot touch someone else's ride", async () => {
    const { id, otp } = await acceptedRide();
    const [stranger, otherCaptain] = [await newUser(), await newCaptain()];
    assert.equal((await api('POST', `/rides/${id}/cancel`, { token: stranger })).status, 409);
    assert.equal((await api('POST', `/captain/rides/${id}/start`, { token: otherCaptain, body: { otp } })).status, 409);
    assert.equal((await api('GET', '/rides/current')).status, 401);
    assert.equal((await api('GET', '/rides/current', { token: otherCaptain })).status, 401);
    await assert.rejects(listener(stranger, 'captain'));
});

test('bad input is rejected', async () => {
    const token = await newUser();
    assert.equal((await api('POST', '/rides', { token, body: {} })).status, 400);
    assert.equal((await api('POST', '/rides', { token, body: { pickup, destination, vehicleType: 'plane' } })).status, 400);
    assert.equal((await api('POST', '/rides/estimate', { token, body: { pickup: { ...pickup, lat: 'x' }, destination } })).status, 400);
    assert.equal((await api('POST', '/rides/not-an-id/cancel', { token })).status, 400);
});

test('booking still works when the map services are down', async () => {
    mapsDown = true;
    const token = await newUser();
    assert.equal((await api('GET', '/maps/search?q=delhi', { token })).status, 503);
    const { status, data } = await api('POST', '/rides/estimate', { token, body: { pickup, destination } });
    assert.equal(status, 200);
    assert.equal(data.approximate, true);
    assert.equal((await book(token)).status, 201);
});

test('place search returns addresses', async () => {
    const { data } = await api('GET', '/maps/search?q=india%20gate', { token: await newUser() });
    assert.deepEqual(data.places, [{ address: 'India Gate, Delhi', lat: 28.6129, lng: 77.2295 }]);
});

test('logging out takes a captain offline and ends the session', async () => {
    const captain = await newCaptain();
    assert.equal((await api('GET', '/captain/logout', { token: captain })).status, 200);
    assert.equal((await api('GET', '/captain/profile', { token: captain })).status, 401);
    assert.equal(await captainmodel.countDocuments({ status: 'active' }), 0);
});
