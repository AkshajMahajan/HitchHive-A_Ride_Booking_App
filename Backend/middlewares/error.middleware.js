module.exports = (err, req, res, next) => {
    if (res.headersSent) return next(err);

    if (err.name === 'ValidationError') {
        const message = Object.values(err.errors)[0]?.message || 'Invalid data';
        return res.status(400).json({ message });
    }
    if (err.code === 11000) {
        return res.status(409).json({ message: 'That already exists' });
    }

    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ message: status >= 500 ? 'Something went wrong' : err.message });
};
