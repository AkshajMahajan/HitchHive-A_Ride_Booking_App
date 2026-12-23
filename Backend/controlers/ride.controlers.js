const rideservice = require('../service/ride.service');
const maps = require('../service/maps.service');

/* ---------- user ---------- */

module.exports.estimate = async (req, res) => {
    const { pickup, destination } = req.body;
    res.json(await rideservice.estimate(pickup, destination));
};

module.exports.create = async (req, res) => {
    res.status(201).json({ ride: await rideservice.createRide(req.user, req.body) });
};

module.exports.currentForUser = async (req, res) => {
    res.json({ ride: await rideservice.currentForUser(req.user) });
};

module.exports.historyForUser = async (req, res) => {
    res.json({ rides: await rideservice.history('user', req.user) });
};

module.exports.cancelByUser = async (req, res) => {
    res.json({ ride: await rideservice.cancelByUser(req.user, req.params.id) });
};

module.exports.rate = async (req, res) => {
    res.json({ ride: await rideservice.rateRide(req.user, req.params.id, req.body.rating) });
};

/* ---------- captain ---------- */

module.exports.setStatus = async (req, res) => {
    res.json({ captain: await rideservice.setCaptainStatus(req.captain, req.body) });
};

module.exports.setLocation = async (req, res) => {
    await rideservice.updateCaptainLocation(req.captain, req.body);
    res.sendStatus(204);
};

module.exports.available = async (req, res) => {
    res.json({ rides: await rideservice.availableRides(req.captain) });
};

module.exports.currentForCaptain = async (req, res) => {
    res.json({ ride: await rideservice.currentForCaptain(req.captain) });
};

module.exports.historyForCaptain = async (req, res) => {
    res.json({ rides: await rideservice.history('captain', req.captain) });
};

module.exports.stats = async (req, res) => {
    const since = req.query.since ? new Date(req.query.since) : new Date(new Date().setHours(0, 0, 0, 0));
    res.json(await rideservice.captainStats(req.captain, since));
};

module.exports.accept = async (req, res) => {
    res.json({ ride: await rideservice.acceptRide(req.captain, req.params.id) });
};

module.exports.decline = async (req, res) => {
    await rideservice.declineRide(req.captain, req.params.id);
    res.sendStatus(204);
};

module.exports.start = async (req, res) => {
    res.json({ ride: await rideservice.startRide(req.captain, req.params.id, req.body.otp) });
};

module.exports.complete = async (req, res) => {
    res.json({ ride: await rideservice.completeRide(req.captain, req.params.id) });
};

module.exports.cancelByCaptain = async (req, res) => {
    await rideservice.cancelByCaptain(req.captain, req.params.id);
    res.sendStatus(204);
};

/* ---------- maps ---------- */

module.exports.searchPlaces = async (req, res) => {
    const { q, lat, lng } = req.query;
    const near = lat !== undefined && lng !== undefined ? { lat, lng } : null;
    res.json({ places: await maps.search(q, near) });
};

module.exports.reversePlace = async (req, res) => {
    res.json({ place: await maps.reverse(req.query.lat, req.query.lng) });
};
