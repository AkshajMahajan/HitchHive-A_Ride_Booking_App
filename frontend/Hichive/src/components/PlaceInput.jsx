import { useEffect, useState } from "react";
import { errorMessage, userApi } from "../lib/api";

const PlaceInput = ({ label, place, onChange, onFocus, active, near, action }) => {
  const [text, setText] = useState(place?.address || "");
  const [query, setQuery] = useState(""); // only what was typed, so picking a place doesn't search again
  const [results, setResults] = useState([]);
  const [note, setNote] = useState("");
  const id = `place-${label}`;

  useEffect(() => {
    if (!place) return;
    setText(place.address);
    setQuery("");
  }, [place]);

  useEffect(() => {
    setResults([]);
    setNote("");
    if (query.trim().length < 3) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { data } = await userApi.get("/maps/search", {
          params: { q: query.trim(), lat: near?.lat, lng: near?.lng },
          signal: controller.signal,
        });
        setResults(data.places);
        if (!data.places.length) setNote("No places found. Try another name or tap the map.");
      } catch (error) {
        if (!controller.signal.aborted) setNote(errorMessage(error));
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, near?.lat, near?.lng]);

  return (
    <div className="mb-4">
      <div className="mb-1 flex items-center justify-between">
        <label htmlFor={id} className="text-gray-700">{label}</label>
        {action}
      </div>
      <input
        id={id}
        value={text}
        onFocus={onFocus}
        onChange={(e) => {
          setText(e.target.value);
          setQuery(e.target.value);
          onChange(null);
        }}
        placeholder="Search, or tap the map"
        autoComplete="off"
        className={`w-full rounded border-2 bg-gray-100 p-3 ${active ? "border-gray-900" : "border-gray-400"}`}
      />
      {note && <p role="status" className="mt-1 text-sm text-gray-600">{note}</p>}
      {results.length > 0 && (
        <ul className="mt-1 divide-y rounded border-2 border-gray-200">
          {results.map((result) => (
            <li key={`${result.lat},${result.lng}`}>
              <button type="button" onClick={() => onChange(result)} className="w-full p-3 text-left text-sm hover:bg-gray-100">
                {result.address}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default PlaceInput;
