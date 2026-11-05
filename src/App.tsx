import { Link, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { Contact } from "./pages/Contact";
import { Dates } from "./pages/Dates";
import { Eligibility } from "./pages/Eligibility";
import { Faq } from "./pages/Faq";
import { Gallery } from "./pages/Gallery";
import { Home } from "./pages/Home";
import { PastRecipients } from "./pages/PastRecipients";
import { SignIn } from "./pages/SignIn";
import { StudentDashboard } from "./pages/StudentDashboard";

function NotFound() {
  return (
    <div className="stack">
      <h1>We could not find that page</h1>
      <p>
        Please go back to the <Link to="/">home page</Link>.
      </p>
    </div>
  );
}

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="eligibility" element={<Eligibility />} />
        <Route path="dates" element={<Dates />} />
        <Route path="faq" element={<Faq />} />
        <Route path="past-recipients" element={<PastRecipients />} />
        <Route path="contact" element={<Contact />} />
        <Route path="sign-in" element={<SignIn />} />
        <Route path="gallery" element={<Gallery />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      {/* Sample signed-in screen; replaced by the real dashboard in step 3 */}
      <Route path="apply" element={<StudentDashboard />} />
    </Routes>
  );
}
