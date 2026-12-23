import { useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Userdatacontext } from "../context/Usercontext";
import { errorMessage, tokenKey, userApi } from "../lib/api";

const UserProtectedWrap = ({ children }) => {
  const navigate = useNavigate();
  const { setuser } = useContext(Userdatacontext);
  const [state, setState] = useState({ loading: true, error: "" });

  useEffect(() => {
    if (!localStorage.getItem(tokenKey.user)) {
      navigate("/user-login");
      return;
    }
    userApi
      .get("/users/profile")
      .then(({ data }) => {
        setuser(data);
        setState({ loading: false, error: "" });
      })
      .catch((error) => {
        // Only log out when the session is really over, not when the network drops
        if (error.response?.status === 401) {
          localStorage.removeItem(tokenKey.user);
          navigate("/user-login");
        } else {
          setState({ loading: false, error: errorMessage(error) });
        }
      });
  }, [navigate, setuser]);

  // Log out here too when the user logs out in another tab
  useEffect(() => {
    const onStorage = () => {
      if (!localStorage.getItem(tokenKey.user)) navigate("/user-login");
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [navigate]);

  if (state.loading) return <div className="p-6">Loading...</div>;
  if (state.error) return <div className="p-6 text-red-700">{state.error}</div>;
  return <>{children}</>;
};

export default UserProtectedWrap;
