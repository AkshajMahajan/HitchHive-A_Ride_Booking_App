import { useCallback, useContext, useEffect, useRef, useState } from "react";
import RideLayout from "../components/RideLayout";
import RideMap from "../components/RideMap";
import { Button, ErrorText, TripPlaces } from "../components/ui";
import { CaptainDataContext } from "../context/Captaincontext";
import useSocket from "../hooks/useSocket";
import { captainApi, errorMessage } from "../lib/api";
import { distance, fullName, rupees } from "../lib/format";
import { getPosition, locationError } from "../lib/location";

const LOCATION_EVERY_MS = 10000;

const Captaainstart = () => {
  const { captain, setCaptain } = useContext(CaptainDataContext);
  const saved = captain.location;
  const [position, setPosition] = useState(saved?.lati !== undefined ? { lat: saved.lati, lng: saved.longi } : null);
  const [requests, setRequests] = useState([]);
  const [ride, setRide] = useState(null);
  const [finished, setFinished] = useState(null);
  const [stats, setStats] = useState(null);
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [gpsError, setGpsError] = useState("");
  const rideRef = useRef(null);
  const online = captain.status === "active";

  const showRide = (next) => {
    rideRef.current = next;
    setRide(next);
  };

  // Catch up with the server on page load and after a lost connection
  const sync = useCallback(async () => {
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const [current, available, totals] = await Promise.all([
        captainApi.get("/captain/rides/current"),
        captainApi.get("/captain/rides/available"),
        captainApi.get("/captain/stats", { params: { since: today.toISOString() } }),
      ]);
      showRide(current.data.ride);
      setRequests(available.data.rides);
      setStats(totals.data);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    sync();
  }, [sync, online]);

  const connected = useSocket("captain", {
    connect: sync,
    "ride:new": (request) => {
      if (!rideRef.current) setRequests((list) => [request, ...list.filter((r) => r._id !== request._id)]);
    },
    "ride:gone": ({ _id }) => setRequests((list) => list.filter((r) => r._id !== _id)),
    "ride:cancelled": ({ _id }) => {
      if (rideRef.current?._id !== _id) return;
      setNotice("The rider cancelled this ride.");
      setOtp("");
      setError("");
      sync();
    },
  });

  // While online, share the location so riders nearby can be matched
  useEffect(() => {
    if (!online || !navigator.geolocation) return;
    let latest = null;
    const send = () => {
      if (latest) captainApi.patch("/captain/location", latest).catch(() => {}); // retried on the next tick
    };
    const watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        const first = !latest;
        latest = { lat: coords.latitude, lng: coords.longitude };
        setPosition(latest);
        setGpsError("");
        if (first) send();
      },
      (err) => setGpsError(locationError(err).message),
      { enableHighAccuracy: true, maximumAge: 5000 }
    );
    const timer = setInterval(send, LOCATION_EVERY_MS);
    return () => {
      navigator.geolocation.clearWatch(watch);
      clearInterval(timer);
    };
  }, [online]);

  const run = async (action) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (err) {
      setError(err.isAxiosError ? errorMessage(err) : err.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleOnline = () =>
    run(async () => {
      const here = online ? null : await getPosition();
      if (here) setPosition(here);
      const { data } = await captainApi.patch("/captain/status", { status: online ? "inactive" : "active", ...here });
      setCaptain(data.captain);
    });

  const accept = (id) =>
    run(async () => {
      try {
        const { data } = await captainApi.post(`/captain/rides/${id}/accept`);
        setFinished(null);
        setRequests([]);
        showRide(data.ride);
      } catch (err) {
        sync();
        throw err;
      }
    });

  const decline = (id) =>
    run(async () => {
      await captainApi.post(`/captain/rides/${id}/decline`);
      setRequests((list) => list.filter((r) => r._id !== id));
    });

  const start = (e) => {
    e.preventDefault();
    run(async () => {
      const { data } = await captainApi.post(`/captain/rides/${ride._id}/start`, { otp });
      setOtp("");
      showRide(data.ride);
    });
  };

  const complete = () =>
    run(async () => {
      const { data } = await captainApi.post(`/captain/rides/${ride._id}/complete`);
      showRide(null);
      setFinished(data.ride);
      await sync();
    });

  const backOut = () =>
    run(async () => {
      await captainApi.post(`/captain/rides/${ride._id}/cancel`);
      setOtp("");
      await sync();
    });

  const goingTo = ride && (ride.status === "ongoing" ? ride.destination : ride.pickup);

  return (
    <RideLayout
      map={<RideMap pickup={ride?.pickup} destination={ride?.destination} route={ride?.route} captain={position} />}
      historyTo="/captain-rides"
      logoutTo="/captain-logout"
      connected={connected}
    >
      {notice && <p role="status" className="mb-4 rounded bg-amber-100 p-3 text-sm">{notice}</p>}
      {online && gpsError && <ErrorText>{gpsError} Riders can&apos;t be matched to you without it.</ErrorText>}

      {ride ? (
        <>
          <h1 className="text-2xl font-bold">
            {ride.status === "ongoing" ? "Ride in progress" : `Pick up ${ride.user.fullname?.firstname || "your rider"}`}
          </h1>
          <p className="my-4 flex justify-between text-lg"><span>{fullName(ride.user)}</span><b>{rupees(ride.fare)}</b></p>
          <TripPlaces ride={ride} />
          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${goingTo.lat},${goingTo.lng}`}
            target="_blank" rel="noreferrer"
            className="my-4 block text-center font-medium text-blue-600 hover:underline"
          >
            Open directions to {ride.status === "ongoing" ? "destination" : "pickup"}
          </a>
          <ErrorText>{error}</ErrorText>
          {ride.status === "accepted" ? (
            <form onSubmit={start}>
              <label htmlFor="otp" className="mb-1 block text-gray-700">Rider&apos;s 4-digit code</label>
              <input
                id="otp" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 4))}
                inputMode="numeric" autoComplete="off" placeholder="0000"
                className="mb-3 w-full rounded border-2 border-gray-400 bg-gray-100 p-3 text-center font-mono text-2xl tracking-[0.3em]"
              />
              <Button type="submit" disabled={busy || otp.length !== 4}>Start ride</Button>
              <Button variant="danger" onClick={backOut} disabled={busy} className="mt-3">Cancel pickup</Button>
            </form>
          ) : (
            <Button onClick={complete} disabled={busy}>Complete ride</Button>
          )}
        </>
      ) : (
        <>
          <div className="mb-4 flex items-center justify-between gap-4">
            <h1 className="text-2xl font-bold">Hi {captain.fullname.firstname}</h1>
            <span className={`rounded-full px-3 py-1 text-sm font-semibold ${online ? "bg-green-100 text-green-800" : "bg-gray-200 text-gray-700"}`}>
              {online ? "Online" : "Offline"}
            </span>
          </div>
          {finished && (
            <p role="status" className="mb-4 rounded bg-green-100 p-4 text-center">
              Ride complete. Collect <b>{rupees(finished.fare)}</b> from {fullName(finished.user)}.
            </p>
          )}
          {stats && (
            <dl className="mb-4 grid grid-cols-3 rounded border-2 border-gray-200 p-3 text-center">
              <div><dd className="text-xl font-bold">{rupees(stats.earnings)}</dd><dt className="text-sm text-gray-600">Today</dt></div>
              <div><dd className="text-xl font-bold">{stats.rides}</dd><dt className="text-sm text-gray-600">Rides today</dt></div>
              <div><dd className="text-xl font-bold">{stats.rating ? `★ ${stats.rating.average}` : "–"}</dd><dt className="text-sm text-gray-600">Rating</dt></div>
            </dl>
          )}
          <ErrorText>{error}</ErrorText>
          <Button variant={online ? "secondary" : "primary"} onClick={toggleOnline} disabled={busy}>
            {online ? "Go offline" : "Go online"}
          </Button>
          <h2 className="mb-2 mt-6 font-semibold">Ride requests</h2>
          {requests.length === 0 && (
            <p className="text-gray-600">
              {online ? `Waiting for ${captain.vehicle.vehicleType} requests near you.` : "Go online to receive requests near you."}
            </p>
          )}
          <ul className="space-y-4">
            {requests.map((request) => (
              <li key={request._id} className="rounded border-2 border-gray-400 p-4">
                <p className="mb-3 flex justify-between">
                  <span>{fullName(request.user)}<span className="block text-sm text-gray-600">{distance(request.away)} away</span></span>
                  <b className="text-xl">{rupees(request.fare)}</b>
                </p>
                <TripPlaces ride={request} />
                <div className="mt-3 flex gap-3">
                  <Button variant="secondary" onClick={() => decline(request._id)} disabled={busy}>Decline</Button>
                  <Button onClick={() => accept(request._id)} disabled={busy}>Accept</Button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </RideLayout>
  );
};

export default Captaainstart;
