import { distance, duration } from "../lib/format";

const styles = {
  primary: "bg-[#111] text-white hover:bg-gray-800",
  secondary: "border-2 border-gray-400 bg-white text-gray-900 hover:bg-gray-100",
  danger: "border-2 border-red-300 bg-white text-red-700 hover:bg-red-50",
};

export const Button = ({ variant = "primary", className = "", ...props }) => (
  <button
    type="button"
    className={`w-full rounded px-4 py-3 text-lg font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]} ${className}`}
    {...props}
  />
);

export const ErrorText = ({ children }) =>
  children ? <p role="alert" className="mb-4 rounded bg-red-50 p-3 text-sm text-red-700">{children}</p> : null;

export const TripPlaces = ({ ride }) => (
  <div className="rounded border-2 border-gray-200 p-3 text-sm">
    <p className="flex gap-3"><b className="text-green-700">A</b><span>{ride.pickup.address}</span></p>
    <p className="mt-2 flex gap-3"><b className="text-red-700">B</b><span>{ride.destination.address}</span></p>
    <p className="mt-2 border-t pt-2 text-gray-600">{distance(ride.distance)} · about {duration(ride.duration)}</p>
  </div>
);

export const Stars = ({ value = 0, onRate, disabled }) =>
  onRate ? (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={disabled}
          onClick={() => onRate(n)}
          aria-label={`Rate ${n} out of 5`}
          className="px-1 text-3xl leading-none text-amber-500 transition hover:scale-110 disabled:opacity-50"
        >
          {n <= value ? "★" : "☆"}
        </button>
      ))}
    </div>
  ) : (
    <span className="text-amber-500" aria-label={`${value} out of 5`}>{"★".repeat(value)}{"☆".repeat(5 - value)}</span>
  );
