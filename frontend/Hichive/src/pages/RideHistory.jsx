import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ErrorText, Stars, TripPlaces } from "../components/ui";
import { captainApi, errorMessage, userApi } from "../lib/api";
import { dateTime, fullName, rupees } from "../lib/format";

const labels = { completed: "Completed", cancelled: "Cancelled", expired: "No captain found" };

const RideHistory = ({ role }) => {
  const [rides, setRides] = useState(null);
  const [error, setError] = useState("");
  const isUser = role === "user";

  useEffect(() => {
    const request = isUser ? userApi.get("/rides/history") : captainApi.get("/captain/rides/history");
    request.then(({ data }) => setRides(data.rides)).catch((err) => setError(errorMessage(err)));
  }, [isUser]);

  const rate = async (id, rating) => {
    setError("");
    try {
      await userApi.post(`/rides/${id}/rate`, { rating });
      setRides((list) => list.map((ride) => (ride._id === id ? { ...ride, rating } : ride)));
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 px-4 py-6">
      <div className="mx-auto max-w-2xl">
        <Link to={isUser ? "/start" : "/cstart"} className="text-blue-600">← Back</Link>
        <h1 className="my-4 text-2xl font-bold">My rides</h1>
        <ErrorText>{error}</ErrorText>
        {!rides && !error && <p>Loading…</p>}
        {rides?.length === 0 && <p className="text-gray-600">Your finished rides will show up here.</p>}
        <ul className="space-y-4">
          {rides?.map((ride) => {
            const other = isUser ? ride.captain : ride.user;
            return (
              <li key={ride._id} className="rounded-lg border-2 border-gray-300 bg-white p-4">
                <div className="mb-3 flex justify-between gap-4">
                  <div>
                    <p className="font-semibold">{dateTime(ride.createdAt)}</p>
                    <p className="text-sm text-gray-600">
                      <span className="capitalize">{ride.vehicleType}</span>
                      {other && ` · ${fullName(other)}`}
                    </p>
                  </div>
                  <div className="text-right">
                    {ride.status === "completed" && <p className="text-lg font-bold">{rupees(ride.fare)}</p>}
                    <p className="text-sm text-gray-600">{labels[ride.status]}</p>
                  </div>
                </div>
                <TripPlaces ride={ride} />
                {ride.status === "completed" && (ride.rating || isUser) && (
                  <div className="mt-3">
                    {ride.rating ? <Stars value={ride.rating} /> : <Stars onRate={(n) => rate(ride._id, n)} />}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};

export default RideHistory;
