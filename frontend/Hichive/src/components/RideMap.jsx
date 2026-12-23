import { useEffect } from "react";
import { MapContainer, Marker, Polyline, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const INDIA = [22.6, 79];

const pin = (color, label) =>
  L.divIcon({
    className: "",
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    html: `<div style="background:${color}" class="flex h-[30px] w-[30px] items-center justify-center rounded-full border-2 border-white text-xs font-bold text-white shadow-lg">${label}</div>`,
  });

const icons = {
  pickup: pin("#15803d", "A"),
  destination: pin("#b91c1c", "B"),
  captain: pin("#111111", '<svg width="14" height="14" viewBox="0 0 24 24" fill="#fbbf24"><path d="M12 2 4 21l8-4 8 4z"/></svg>'),
};

const FitView = ({ points }) => {
  const map = useMap();
  const key = JSON.stringify(points);

  useEffect(() => {
    const list = JSON.parse(key);
    if (list.length === 1) map.setView(list[0], 15);
    if (list.length > 1) map.fitBounds(list, { padding: [50, 50], maxZoom: 16 });
  }, [key, map]);

  useEffect(() => {
    // Leaflet has to be told when its container changes size
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);

  return null;
};

const ClickToPick = ({ onPick }) => {
  useMapEvents({ click: ({ latlng }) => onPick({ lat: latlng.lat, lng: latlng.wrap().lng }) });
  return null;
};

const RideMap = ({ pickup, destination, captain, route, onPick }) => {
  const at = (place) => [place.lat, place.lng];
  // The captain moves all the time, so only follow them when there is nothing else to show
  const points = [pickup, destination].filter(Boolean).map(at);
  if (!points.length && captain) points.push(at(captain));

  return (
    <MapContainer center={INDIA} zoom={5} className="isolate h-full w-full">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitView points={points} />
      {onPick && <ClickToPick onPick={onPick} />}
      {route?.length > 1 && <Polyline positions={route} pathOptions={{ color: "#111111", weight: 5, opacity: 0.8 }} />}
      {pickup && <Marker position={at(pickup)} icon={icons.pickup} alt="Pickup" />}
      {destination && <Marker position={at(destination)} icon={icons.destination} alt="Destination" />}
      {captain && <Marker position={at(captain)} icon={icons.captain} alt="Captain" />}
    </MapContainer>
  );
};

export default RideMap;
