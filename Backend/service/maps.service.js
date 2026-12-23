const HttpError = require('../utils/httperror');

const geocoder = () => process.env.GEOCODER_URL || 'https://photon.komoot.io';
const router = () => process.env.ROUTER_URL || 'https://router.project-osrm.org';

async function getJson(url) {
    const response = await fetch(url, {
        headers: { 'User-Agent': 'HitchHive/1.0 (github.com/AkshajMahajan/HitchHive-A_Ride_Booking_App)' },
        signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) throw new Error(`Map service answered ${response.status}`);
    return response.json();
}

// Straight-line distance in metres
function haversine(a, b) {
    const rad = (deg) => (deg * Math.PI) / 180;
    const dLat = rad(b.lat - a.lat);
    const dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 +
        Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function toPlace(feature) {
    const p = feature.properties || {};
    const [lng, lat] = feature.geometry.coordinates;
    const street = [p.housenumber, p.street].filter(Boolean).join(' ');
    const parts = [p.name, street, p.district, p.city, p.state].filter(Boolean);
    return { address: [...new Set(parts)].join(', ') || p.country || 'Unnamed place', lat, lng };
}

async function geocode(path, params) {
    try {
        const data = await getJson(`${geocoder()}${path}?${new URLSearchParams(params)}`);
        return (data.features || []).map(toPlace);
    } catch (err) {
        console.error('Geocoder error:', err.message);
        throw new HttpError(503, 'Place search is unavailable. You can still pick a spot on the map.');
    }
}

module.exports.haversine = haversine;

module.exports.search = (query, near) =>
    geocode('/api/', { q: query, limit: 5, ...(near && { lat: near.lat, lon: near.lng }) });

module.exports.reverse = async (lat, lng) => {
    const [place] = await geocode('/reverse', { lat, lon: lng });
    // Keep the exact point that was picked, not the centre of the nearest building
    return { address: place?.address || `Pinned spot (${lat.toFixed(4)}, ${lng.toFixed(4)})`, lat, lng };
};

module.exports.getRoute = async (from, to) => {
    try {
        const data = await getJson(
            `${router()}/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=simplified&geometries=geojson`
        );
        const [route] = data.routes || [];
        if (!route) throw new Error('No route found');
        return {
            distance: Math.round(route.distance),
            duration: Math.round(route.duration),
            route: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
            approximate: false,
        };
    } catch (err) {
        // Booking should still work if the router is down: estimate from the straight line
        console.error('Router error, using an estimate:', err.message);
        const distance = Math.round(haversine(from, to) * 1.3);
        return {
            distance,
            duration: Math.round(distance / (25 / 3.6)), // about 25 km/h in city traffic
            route: [[from.lat, from.lng], [to.lat, to.lng]],
            approximate: true,
        };
    }
};
