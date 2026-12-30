import { useLayoutEffect } from "react";
import { useLocation, useNavigationType } from "react-router";
/** A page that is opened with a click starts at its top. With the browser's back button the old place is kept. */
export function ScrollTop() {
    const { pathname, search } = useLocation();
    const how = useNavigationType();
    const as = new URLSearchParams(search).get("as"); // the sign-up page is a different form for each kind of account
    useLayoutEffect(() => {
        if (how !== "POP")
            window.scrollTo({ top: 0, behavior: "instant" });
    }, [pathname, as]);
    return null;
}
