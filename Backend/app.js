const express = require('express');
const app = express();
const dotenv = require('dotenv');
const cookie = require('cookie-parser');
dotenv.config();
const cors = require('cors');
const connecttodb = require('./db/db');
const userroutes = require('./routes/user.routes');
const captainroutes = require('./routes/captain.routes');
const rideroutes = require('./routes/ride.routes');
const maproutes = require('./routes/map.routes');
const errorhandler = require('./middlewares/error.middleware');

app.use(express.json()); // Ensure this is applied before routes
app.use(express.urlencoded({ extended: true }));
app.use(cors({ origin: process.env.CLIENT_URL || '*' }));

connecttodb();

// Debugging middleware to check incoming requests
app.use((req, res, next) => {
    console.log(`Incoming request: ${req.method} ${req.path}`);
    next();
});

// Register routes
app.use('/users', userroutes);
app.use('.users', userroutes);
app.use('/captain' , captainroutes);
app.use('/rides', rideroutes);
app.use('/maps', maproutes);
app.use(cookie());

app.get('/', (req, res) => {
    res.send("Hello world");
});

// Must stay last
app.use(errorhandler);

module.exports = app;
