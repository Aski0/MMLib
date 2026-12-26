import { Route, Routes } from "react-router-dom";
import { AuthProvider } from "./features/auth/AuthContext";
import Account from "./pages/Account";
import AddProposalPage from "./pages/AddProposalPage";
import AdminPanelPage from "./pages/AdminPanelPage";
import ExplorePage from "./pages/ExplorePage";
import Home from "./pages/Home";
import LoginPage from "./pages/LoginPage";
import MovieDetails from "./pages/MovieDetails";
import MyLists from "./pages/MyLists";
import RegisterPage from "./pages/RegisterPage";
import Search from "./pages/Search";

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/search" element={<Search />} />
        <Route path="/eksploruj" element={<ExplorePage />} />
        <Route path="/lists" element={<MyLists />} />
        <Route path="/propozycje" element={<AddProposalPage />} />
        <Route path="/admin" element={<AdminPanelPage />} />
        <Route path="/account" element={<Account />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/movies/:id" element={<MovieDetails />} />
      </Routes>
    </AuthProvider>
  );
}
