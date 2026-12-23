const http = require('http');
const app = require('./app');
const { initsocket } = require('./socket');
const { expireOldRides } = require('./service/ride.service');
const port = process.env.PORT || 5000;

const server = http.createServer(app);
initsocket(server);

setInterval(() => {
    expireOldRides().catch((err) => console.error('Could not expire old rides:', err.message));
}, 15 * 1000);

server.listen(port , ()=>{
    console.log(`server is listening on port ${port}`);
});

