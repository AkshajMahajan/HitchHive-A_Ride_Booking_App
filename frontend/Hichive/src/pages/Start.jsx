import { useCallback, useEffect, useRef, useState } from "react";
import PlaceInput from "../components/PlaceInput";
import RideLayout from "../components/RideLayout";
import RideMap from "../components/RideMap";
import { Button, ErrorText, Stars, TripPlaces } from "../components/ui";
import useSocket from "../hooks/useSocket";
import { errorMessage, userApi } from "../lib/api";
import { distance, duration, fullName, rupees } from "../lib/format";
import { getPosition } from "../lib/location";

const vehicles = [
  { type: "bike", name: "Bike", note: "1 person, quickest in traffic" },
  { type: "auto", name: "Auto", note: "Up to 3 people" },
  { type: "car", name: "Car", note: "Up to 4 people" },
];

const Start = () => {
  const [pickup, setPickup] = useState(null);
  const [destination, setDestination] = useState(null);
  const [field, setField] = useState("pickup"); // which one a tap on the map fills in
  const [estimate, setEstimate] = useState(null);
  const [vehicleType, setVehicleType] = useState("car");
  const [ride, setRide] = useState(null);
  const [captainAt, setCaptainAt] = useState(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const rideRef = useRef(null);

  const showRide = useCallback((next) => {
    rideRef.current = next;
    setRide(next);
    setCaptainAt(next?.captain?.location || null);
  }, []);

  // Catch up with the server on page load and after a lost connection
  const sync = useCallback(async () => {
    try {
      const { data } = await userApi.get("/rides/current");
      const known = rideRef.current;
      if (data.ride) {
        showRide(data.ride);
      } else if (known && ["requested", "accepted", "ongoing"].includes(known.status)) {
        // It ended while we were disconnected
        const history = await userApi.get("/rides/history");
        showRide(history.data.rides.find((r) => r._id === known._id) || null);
      }
      setError("");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setReady(true);
    }
  }, [showRide]);

  useEffect(() => {
    sync();
  }, [sync]);

  const connected = useSocket("user", {
    connect: sync,
    "ride:update": showRide,
    "captain:location": ({ rideId, lat, lng }) => {
      if (rideRef.current?._id === rideId) setCaptainAt({ lat, lng });
    },
  });

  useEffect(() => {
    setEstimate(null);
    if (!pickup || !destination) return;
    const controller = new AbortController();
    setError("");
    userApi
      .post("/rides/estimate", { pickup, destination }, { signal: controller.signal })
      .then(({ data }) => setEstimate(data))
      .catch((err) => {
        if (!controller.signal.aborted) setError(errorMessage(err));
      });
    return () => controller.abort();
  }, [pickup, destination]);

  const run = async (action) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(err.isAxiosError ? errorMessage(err) : err.message);
    } finally {
      setBusy(false);
    }
  };

  const setPlace = (which, place) => {
    if (which === "pickup") setPickup(place);
    else setDestination(place);
  };

  const pickPoint = async (which, { lat, lng }) => {
    let place = { address: `Pinned spot (${lat.toFixed(4)}, ${lng.toFixed(4)})`, lat, lng };
    try {
      const { data } = await userApi.get("/maps/reverse", { params: { lat, lng } });
      place = data.place;
    } catch {
      // The pin still works without a street name
    }
    setPlace(which, place);
    if (which === "pickup") setField("destination");
  };

  const locateMe = () => run(async () => pickPoint("pickup", await getPosition()));

  const book = () =>
    run(async () => {
      const { data } = await userApi.post("/rides", { pickup, destination, vehicleType });
      // A captain may have accepted before this answer arrived; keep the newer state
      if (rideRef.current?._id !== data.ride._id) showRide(data.ride);
    });

  const cancel = () =>
    run(async () => {
      await userApi.post(`/rides/${ride._id}/cancel`);
      showRide(null);
    });

  const rate = (rating) =>
    run(async () => {
      const { data } = await userApi.post(`/rides/${ride._id}/rate`, { rating });
      showRide(data.ride);
    });

  const newRide = () => {
    showRide(null);
    setPickup(null);
    setDestination(null);
    setField("pickup");
    setError("");
  };

  const map = ride ? (
    <RideMap pickup={ride.pickup} destination={ride.destination} route={ride.route} captain={captainAt} />
  ) : (
    <RideMap pickup={pickup} destination={destination} route={estimate?.route} onPick={(point) => pickPoint(field, point)} />
  );

  const captainCard = ride?.captain && (
    <div className="my-4 rounded border-2 border-gray-200 p-3">
      <div className="flex items-center justify-between gap-3">
        <span className="font-semibold">{fullName(ride.captain)}</span>
        {ride.captain.rating && (
          <span className="text-sm text-gray-600">★ {ride.captain.rating.average} ({ride.captain.rating.count})</span>
        )}
      </div>
      <p className="mt-1 text-sm capitalize text-gray-600">{ride.captain.vehicle.color} {ride.captain.vehicle.vehicleType}</p>
      <p className="mt-2 inline-block rounded border-2 border-gray-900 px-3 py-1 font-mono text-lg font-bold uppercase">
        {ride.captain.vehicle.plate}
      </p>
    </div>
  );

  let panel;
  if (!ready) {
    panel = <p>Loading…</p>;
  } else if (!ride) {
    panel = (
      <>
        <h1 className="mb-4 text-2xl font-bold">Where to?</h1>
        <PlaceInput
          label="Pickup" place={pickup} active={field === "pickup"} near={destination}
          onFocus={() => setField("pickup")} onChange={(place) => setPlace("pickup", place)}
          action={
            <button type="button" onClick={locateMe} disabled={busy} className="text-sm font-medium text-blue-600 disabled:opacity-50">
              Use my location
            </button>
          }
        />
        <PlaceInput
          label="Destination" place={destination} active={field === "destination"} near={pickup}
          onFocus={() => setField("destination")} onChange={(place) => setPlace("destination", place)}
        />
        <ErrorText>{error}</ErrorText>
        {pickup && destination && !estimate && !error && <p>Finding the route…</p>}
        {estimate && (
          <>
            <p className="mb-3 text-sm text-gray-600">
              {distance(estimate.distance)} · about {duration(estimate.duration)}
              {estimate.approximate && " (estimated, live routing is unavailable)"}
            </p>
            <fieldset className="mb-4 space-y-2">
              <legend className="mb-2 text-gray-700">Choose a vehicle</legend>
              {vehicles.map(({ type, name, note }) => (
                <label
                  key={type}
                  className={`flex cursor-pointer items-center gap-3 rounded border-2 p-3 ${vehicleType === type ? "border-gray-900 bg-amber-50" : "border-gray-300"}`}
                >
                  <input type="radio" name="vehicle" checked={vehicleType === type} onChange={() => setVehicleType(type)} className="accent-black" />
                  <span>
                    <span className="block font-semibold">{name}</span>
                    <span className="text-sm text-gray-600">{note}</span>
                  </span>
                  <span className="ml-auto text-lg font-bold">{rupees(estimate.fares[type])}</span>
                </label>
              ))}
            </fieldset>
            <Button onClick={book} disabled={busy}>{busy ? "Booking…" : `Book ${vehicleType}`}</Button>
            <p className="mt-2 text-center text-sm text-gray-600">Pay your captain in cash or UPI after the ride</p>
          </>
        )}
      </>
    );
  } else if (ride.status === "requested") {
    panel = (
      <>
        <h1 className="text-2xl font-bold">Finding you a captain</h1>
        <p className="mb-4 mt-1 text-gray-600">Nearby {ride.vehicleType} captains can see your request.</p>
        <div className="mb-4 h-1.5 overflow-hidden rounded bg-gray-200">
          <div className="h-full w-full animate-pulse bg-amber-400" />
        </div>
        <TripPlaces ride={ride} />
        <p className="my-4 flex justify-between text-lg font-bold"><span>Fare</span><span>{rupees(ride.fare)}</span></p>
        <ErrorText>{error}</ErrorText>
        <Button variant="danger" onClick={cancel} disabled={busy}>Cancel request</Button>
      </>
    );
  } else if (ride.status === "accepted") {
    panel = (
      <>
        <h1 className="text-2xl font-bold">Your captain is on the way</h1>
        {captainCard}
        <div className="mb-4 rounded bg-amber-100 p-4 text-center">
          <p className="text-sm">Tell your captain this code to start the ride</p>
          <p className="mt-1 font-mono text-4xl font-bold tracking-[0.3em]">{ride.otp}</p>
        </div>
        <TripPlaces ride={ride} />
        <p className="my-4 flex justify-between text-lg font-bold"><span>Fare</span><span>{rupees(ride.fare)}</span></p>
        <ErrorText>{error}</ErrorText>
        <Button variant="danger" onClick={cancel} disabled={busy}>Cancel ride</Button>
      </>
    );
  } else if (ride.status === "ongoing") {
    panel = (
      <>
        <h1 className="text-2xl font-bold">You&apos;re on your way</h1>
        {captainCard}
        <TripPlaces ride={ride} />
        <p className="my-4 flex justify-between text-lg font-bold"><span>Fare</span><span>{rupees(ride.fare)}</span></p>
        <ErrorText>{error}</ErrorText>
      </>
    );
  } else if (ride.status === "completed") {
    panel = (
      <>
        <h1 className="text-2xl font-bold">You&apos;ve arrived</h1>
        <p className="my-4 rounded bg-amber-100 p-4 text-center">
          Pay {fullName(ride.captain)}
          <span className="block text-4xl font-bold">{rupees(ride.fare)}</span>
        </p>
        <p className="mb-2 font-medium">{ride.rating ? "Thanks for rating" : "How was your captain?"}</p>
        <div className="mb-4">
          {ride.rating ? <Stars value={ride.rating} /> : <Stars onRate={rate} disabled={busy} />}
        </div>
        <ErrorText>{error}</ErrorText>
        <Button onClick={newRide}>Book another ride</Button>
      </>
    );
  } else {
    panel = (
      <>
        <h1 className="text-2xl font-bold">{ride.status === "expired" ? "No captain accepted" : "Ride cancelled"}</h1>
        <p className="mb-4 mt-1 text-gray-600">
          {ride.status === "expired" ? "Nobody nearby could take this ride. Try again or choose another vehicle." : "You have not been charged."}
        </p>
        <Button onClick={() => { showRide(null); setError(""); }}>Try again</Button>
      </>
    );
  }

  return (
    <RideLayout map={map} historyTo="/rides" logoutTo="/user/logout" connected={connected}>
      {panel}
    </RideLayout>
  );
};

export default Start;
