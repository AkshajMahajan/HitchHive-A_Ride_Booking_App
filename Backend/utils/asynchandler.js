// Express 4 does not catch errors thrown in async handlers. Without this, one bad
// request becomes an unhandled rejection and stops the whole server.
module.exports = (handler) => (req, res, next) =>
    Promise.resolve(handler(req, res, next)).catch(next);
