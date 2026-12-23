const { validationResult } = require('express-validator');

// Runs after express-validator rules and stops the request if any of them failed.
module.exports = (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
    }
    next();
};
