const crypto = require('crypto');
const ridemodel = require('../models/ride.model');
const captainmodel = require('../models/captain.model');
const maps = require('./maps.service');
const config = require('../config/ride.config');
const HttpError = require('../utils/httperror');
const { notify, notifyAllCaptains } = require('../socket');

const newOtp = () => String(crypto.randomInt(0, 10000)).padStart(4, '0');
const captainPoint = (captain) => ({ lat: captain.location?.lati, lng: captain.location?.longi });
const hasLocation = (captain) =>
    Number.isFinite(captain.location?.lati) && Number.isFinite(captain.location?.longi);

/* ---------- fares ---------- */

function calculateFare(vehicleType, distance, duration) {
    const f = config.fares[vehicleType];
    const total = f.base + (distance / 1000) * f.perKm + (duration / 60) * f.perMin;
    return Math.max(f.minimum, Math.round(total));
}

async function planTrip(pickup, destination) {
    const trip = await maps.getRoute(pickup, destination);
    if (trip.distance < config.minDistanceM) {
        throw new HttpError(400, 'Pickup and destination are too close together');
    }
    if (trip.distance > config.maxDistanceM) {
        throw new HttpError(400, `Rides are limited to ${config.maxDistanceM / 1000} km`);
    }
    return trip;
}

async function estimate(pickup, destination) {
    const trip = await planTrip(pickup, destination);
    const fares = {};
    for (const type of Object.keys(config.fares)) {
        fares[type] = calculateFare(type, trip.distance, trip.duration);
    }
    return { ...trip, fares };
}

/* ---------- what each side is allowed to see ---------- */

function baseView(ride) {
    const { _id, pickup, destination, vehicleType, fare, distance, duration, route, status,
        rating, createdAt, completedAt } = ride;
    return { _id, pickup, destination, vehicleType, fare, distance, duration, route, status,
        rating, createdAt, completedAt };
}

async function captainRating(captainId) {
    const [result] = await ridemodel.aggregate([
        { $match: { captain: captainId, rating: { $exists: true } } },
        { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);
    return result ? { average: Math.round(result.average * 10) / 10, count: result.count } : null;
}

async function viewForUser(rideId) {
    const ride = await ridemodel.findById(rideId).select('+otp').populate('captain');
    const view = baseView(ride);
    if (ride.captain) {
        view.captain = {
            fullname: ride.captain.fullname,
            vehicle: ride.captain.vehicle,
            rating: await captainRating(ride.captain._id),
        };
        if (ride.active && hasLocation(ride.captain)) view.captain.location = captainPoint(ride.captain);
    }
    if (ride.status === 'accepted') view.otp = ride.otp; // the rider reads this out to the captain
    return view;
}

async function viewForCaptain(rideId) {
    const ride = await ridemodel.findById(rideId).populate('user');
    return { ...baseView(ride), user: { fullname: ride.user?.fullname } };
}

async function pushToUser(ride) {
    const view = await viewForUser(ride._id);
    notify('user', ride.user, 'ride:update', view);
    return view;
}

/* ---------- finding captains ---------- */

const requestCutoff = () => new Date(Date.now() - config.requestTimeoutMs);

async function offerToCaptains(ride) {
    const captains = await captainmodel.find({
        status: 'active',
        'vehicle.vehicleType': ride.vehicleType,
        locationAt: { $gte: new Date(Date.now() - config.captainStaleMs) },
        _id: { $nin: ride.declinedBy },
    });
    const busy = new Set((await ridemodel.find({
        active: true, captain: { $in: captains.map((c) => c._id) },
    }).distinct('captain')).map(String));

    const view = await viewForCaptain(ride._id);
    for (const captain of captains) {
        if (busy.has(String(captain._id)) || !hasLocation(captain)) continue;
        const away = maps.haversine(captainPoint(captain), ride.pickup);
        if (away <= config.searchRadiusKm * 1000) {
            notify('captain', captain._id, 'ride:new', { ...view, away: Math.round(away) });
        }
    }
}

/* ---------- user actions ---------- */

async function createRide(user, { pickup, destination, vehicleType }) {
    if (await ridemodel.exists({ user: user._id, active: true })) {
        throw new HttpError(409, 'You already have a ride in progress');
    }
    // The fare is always worked out here, never taken from the browser
    const trip = await planTrip(pickup, destination);
    let ride;
    try {
        ride = await ridemodel.create({
            user: user._id, pickup, destination, vehicleType,
            fare: calculateFare(vehicleType, trip.distance, trip.duration),
            distance: trip.distance, duration: trip.duration, route: trip.route,
            otp: newOtp(),
        });
    } catch (err) {
        if (err.code === 11000) throw new HttpError(409, 'You already have a ride in progress');
        throw err;
    }
    await offerToCaptains(ride);
    return viewForUser(ride._id);
}

async function currentForUser(user) {
    const ride = await ridemodel.findOne({ user: user._id, active: true });
    return ride ? viewForUser(ride._id) : null;
}

async function cancelByUser(user, rideId) {
    const ride = await ridemodel.findOneAndUpdate(
        { _id: rideId, user: user._id, status: { $in: ['requested', 'accepted'] } },
        { status: 'cancelled', active: false, cancelledAt: new Date() },
        { new: true }
    );
    if (!ride) throw new HttpError(409, 'This ride can no longer be cancelled');
    if (ride.captain) notify('captain', ride.captain, 'ride:cancelled', { _id: ride._id });
    notifyAllCaptains('ride:gone', { _id: ride._id });
    return viewForUser(ride._id);
}

async function rateRide(user, rideId, rating) {
    const ride = await ridemodel.findOneAndUpdate(
        { _id: rideId, user: user._id, status: 'completed', rating: { $exists: false } },
        { rating },
        { new: true }
    );
    if (!ride) throw new HttpError(409, 'This ride cannot be rated');
    return viewForUser(ride._id);
}

/* ---------- captain actions ---------- */

async function setCaptainStatus(captain, { status, lat, lng }) {
    if (status === 'inactive' && await ridemodel.exists({ captain: captain._id, active: true })) {
        throw new HttpError(409, 'Finish your current ride before going offline');
    }
    const update = { status };
    if (status === 'active') {
        update.location = { lati: lat, longi: lng };
        update.locationAt = new Date();
    }
    return captainmodel.findByIdAndUpdate(captain._id, update, { new: true });
}

async function updateCaptainLocation(captain, { lat, lng }) {
    await captainmodel.updateOne(
        { _id: captain._id },
        { location: { lati: lat, longi: lng }, locationAt: new Date() }
    );
    const ride = await ridemodel.findOne({ captain: captain._id, active: true }).select('user');
    if (ride) notify('user', ride.user, 'captain:location', { rideId: ride._id, lat, lng });
}

async function availableRides(captain) {
    if (captain.status !== 'active' || !hasLocation(captain)) return [];
    if (await ridemodel.exists({ captain: captain._id, active: true })) return [];
    const rides = await ridemodel.find({
        status: 'requested',
        vehicleType: captain.vehicle.vehicleType,
        requestedAt: { $gt: requestCutoff() },
        declinedBy: { $ne: captain._id },
    }).populate('user').sort({ requestedAt: -1 }).limit(200);

    return rides
        .map((ride) => ({
            ...baseView(ride),
            user: { fullname: ride.user?.fullname },
            away: Math.round(maps.haversine(captainPoint(captain), ride.pickup)),
        }))
        .filter((ride) => ride.away <= config.searchRadiusKm * 1000)
        .sort((a, b) => a.away - b.away);
}

async function currentForCaptain(captain) {
    const ride = await ridemodel.findOne({ captain: captain._id, active: true });
    return ride ? viewForCaptain(ride._id) : null;
}

async function acceptRide(captain, rideId) {
    if (captain.status !== 'active') throw new HttpError(409, 'Go online to accept rides');
    let ride;
    try {
        // One atomic update: if two captains tap Accept together, only one can match
        ride = await ridemodel.findOneAndUpdate(
            {
                _id: rideId, status: 'requested',
                vehicleType: captain.vehicle.vehicleType,
                requestedAt: { $gt: requestCutoff() },
            },
            { status: 'accepted', captain: captain._id, acceptedAt: new Date() },
            { new: true }
        );
    } catch (err) {
        if (err.code === 11000) throw new HttpError(409, 'Finish your current ride first');
        throw err;
    }
    if (!ride) throw new HttpError(409, 'This ride is no longer available');
    notifyAllCaptains('ride:gone', { _id: ride._id });
    await pushToUser(ride);
    return viewForCaptain(ride._id);
}

async function declineRide(captain, rideId) {
    await ridemodel.updateOne(
        { _id: rideId, status: 'requested' },
        { $addToSet: { declinedBy: captain._id } }
    );
}

async function startRide(captain, rideId, otp) {
    const mine = { _id: rideId, captain: captain._id, status: 'accepted' };
    const now = new Date();

    // Count the attempt before checking it, so parallel guesses cannot skip the limit
    const ride = await ridemodel.findOneAndUpdate(
        { ...mine, $or: [{ otpLockedUntil: { $exists: false } }, { otpLockedUntil: { $lte: now } }] },
        { $inc: { otpAttempts: 1 } },
        { new: true }
    ).select('+otp +otpAttempts');
    if (!ride) {
        if (await ridemodel.exists(mine)) {
            throw new HttpError(429, 'Too many wrong codes. Wait a minute and try again.');
        }
        throw new HttpError(409, 'This ride cannot be started');
    }
    if (ride.otpAttempts >= config.maxOtpAttempts) {
        await ridemodel.updateOne(mine, {
            otpAttempts: 0, otpLockedUntil: new Date(now.getTime() + config.otpLockMs),
        });
    }
    if (ride.otp !== otp) throw new HttpError(400, 'Wrong code. Ask the rider for the 4-digit code.');

    const started = await ridemodel.findOneAndUpdate(mine, { status: 'ongoing', startedAt: now }, { new: true });
    if (!started) throw new HttpError(409, 'This ride cannot be started');
    await pushToUser(started);
    return viewForCaptain(started._id);
}

async function completeRide(captain, rideId) {
    const ride = await ridemodel.findOneAndUpdate(
        { _id: rideId, captain: captain._id, status: 'ongoing' },
        { status: 'completed', active: false, completedAt: new Date() },
        { new: true }
    );
    if (!ride) throw new HttpError(409, 'This ride cannot be completed');
    await pushToUser(ride);
    return viewForCaptain(ride._id);
}

// If a captain backs out before the trip starts, the rider goes back to searching
async function cancelByCaptain(captain, rideId) {
    const ride = await ridemodel.findOneAndUpdate(
        { _id: rideId, captain: captain._id, status: 'accepted' },
        {
            $set: { status: 'requested', requestedAt: new Date(), otp: newOtp(), otpAttempts: 0 },
            $unset: { captain: 1, acceptedAt: 1, otpLockedUntil: 1 },
            $addToSet: { declinedBy: captain._id },
        },
        { new: true }
    );
    if (!ride) throw new HttpError(409, 'This ride can no longer be cancelled');
    await pushToUser(ride);
    await offerToCaptains(ride);
}

async function captainStats(captain, since) {
    const [result] = await ridemodel.aggregate([
        { $match: { captain: captain._id, status: 'completed', completedAt: { $gte: since } } },
        { $group: { _id: null, earnings: { $sum: '$fare' }, rides: { $sum: 1 } } },
    ]);
    return {
        earnings: result?.earnings || 0,
        rides: result?.rides || 0,
        rating: await captainRating(captain._id),
    };
}

/* ---------- shared ---------- */

async function history(role, account) {
    const other = role === 'user' ? 'captain' : 'user';
    const rides = await ridemodel.find({ [role]: account._id, active: false })
        .select('-route').populate(other).sort({ createdAt: -1 }).limit(50);
    return rides.map((ride) => ({
        ...baseView(ride),
        [other]: ride[other] && {
            fullname: ride[other].fullname,
            ...(other === 'captain' && { vehicle: ride.captain.vehicle }),
        },
    }));
}

// Runs on a timer (see server.js)
async function expireOldRides() {
    const old = await ridemodel.find({ status: 'requested', requestedAt: { $lte: requestCutoff() } }).select('_id');
    for (const { _id } of old) {
        const ride = await ridemodel.findOneAndUpdate(
            { _id, status: 'requested', requestedAt: { $lte: requestCutoff() } },
            { status: 'expired', active: false },
            { new: true }
        );
        if (!ride) continue; // accepted or cancelled in the meantime
        await pushToUser(ride);
        notifyAllCaptains('ride:gone', { _id });
    }
}

module.exports = {
    calculateFare, estimate, createRide, currentForUser, cancelByUser, rateRide,
    setCaptainStatus, updateCaptainLocation, availableRides, currentForCaptain,
    acceptRide, declineRide, startRide, completeRide, cancelByCaptain, captainStats,
    history, expireOldRides,
};
