// Everything you may want to tune about rides lives here. Fares are in rupees.
module.exports = {
    fares: {
        bike: { base: 20, perKm: 8, perMin: 1, minimum: 30 },
        auto: { base: 30, perKm: 12, perMin: 1.5, minimum: 45 },
        car: { base: 50, perKm: 16, perMin: 2, minimum: 80 },
    },
    searchRadiusKm: 5,            // how far from the pickup we look for captains
    requestTimeoutMs: 3 * 60 * 1000, // a request nobody accepts expires after this
    captainStaleMs: 2 * 60 * 1000,   // ignore captains who stopped sending their location
    minDistanceM: 100,
    maxDistanceM: 150 * 1000,
    maxOtpAttempts: 5,
    otpLockMs: 60 * 1000,
};
