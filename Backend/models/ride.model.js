const mongoose = require('mongoose');

const placeSchema = new mongoose.Schema({
    address: { type: String, required: true, trim: true, maxlength: 300 },
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 },
}, { _id: false });

const rideSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'user', required: true },
    captain: { type: mongoose.Schema.Types.ObjectId, ref: 'captain' },
    pickup: { type: placeSchema, required: true },
    destination: { type: placeSchema, required: true },
    vehicleType: { type: String, enum: ['car', 'bike', 'auto'], required: true },
    fare: { type: Number, required: true },
    distance: { type: Number, required: true }, // metres
    duration: { type: Number, required: true }, // seconds
    route: { type: [[Number]], default: undefined }, // [lat, lng] points for the map
    status: {
        type: String,
        enum: ['requested', 'accepted', 'ongoing', 'completed', 'cancelled', 'expired'],
        default: 'requested',
    },
    // True until the ride ends. The unique indexes below use it to guarantee that a
    // user or a captain never has two rides at once, even if two requests race.
    active: { type: Boolean, default: true },
    otp: { type: String, required: true, select: false },
    otpAttempts: { type: Number, default: 0, select: false },
    otpLockedUntil: { type: Date, select: false },
    declinedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'captain' }],
    rating: { type: Number, min: 1, max: 5 },
    requestedAt: { type: Date, default: Date.now },
    acceptedAt: Date,
    startedAt: Date,
    completedAt: Date,
    cancelledAt: Date,
}, { timestamps: true });

rideSchema.index({ user: 1 }, {
    name: 'one_active_ride_per_user',
    unique: true,
    partialFilterExpression: { active: true },
});
rideSchema.index({ captain: 1 }, {
    name: 'one_active_ride_per_captain',
    unique: true,
    partialFilterExpression: { active: true, captain: { $exists: true } },
});
rideSchema.index({ status: 1, vehicleType: 1, requestedAt: -1 });
rideSchema.index({ user: 1, createdAt: -1 });
rideSchema.index({ captain: 1, createdAt: -1 });

module.exports = mongoose.model('ride', rideSchema);
