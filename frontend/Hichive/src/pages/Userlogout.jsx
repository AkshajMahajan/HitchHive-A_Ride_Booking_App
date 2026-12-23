import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { userApi, tokenKey } from "../lib/api";

const Userlogout = () => {
  const navigate = useNavigate();

  useEffect(() => {
    // Leave this device logged out even if the server can't be reached
    userApi
      .get("/users/logout")
      .catch((error) => console.error("Logout error:", error.message))
      .finally(() => {
        localStorage.removeItem(tokenKey.user);
        navigate("/user-login");
      });
  }, [navigate]);

  return <div className="p-6">Logging out...</div>;
};

export default Userlogout;
