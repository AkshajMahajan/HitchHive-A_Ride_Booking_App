const { Server } = require('socket.io');
const { verifyToken } = require('./middlewares/auth.mddlewares');

let io;

// Sockets only push updates from the server. Every action (book, accept, cancel...)
// is a normal HTTP request, so it goes through the same auth and validation.
module.exports.initsocket = (server) => {
    io = new Server(server, { cors: { origin: process.env.CLIENT_URL || '*' } });

    io.use(async (socket, next) => {
        try {
            const { token, role } = socket.handshake.auth || {};
            if (role !== 'user' && role !== 'captain') throw new Error('Unknown role');
            const account = await verifyToken(token, role);
            socket.join(`${role}:${account._id}`);
            if (role === 'captain') socket.join('captains');
            next();
        } catch {
            next(new Error('Unauthorized'));
        }
    });

    return io;
};

module.exports.notify = (role, id, event, payload) => {
    if (io && id) io.to(`${role}:${id}`).emit(event, payload);
};

module.exports.notifyAllCaptains = (event, payload) => {
    if (io) io.to('captains').emit(event, payload);
};
