import { Route, Routes } from "react-router-dom";
import BottomNav from "./components/BottomNav";
import Account from "./pages/Account";
import Home from "./pages/Home";
import MovieDetails from "./pages/MovieDetails";
import MyLists from "./pages/MyLists";
import Search from "./pages/Search";

export default function App() {
  return (
    <div className="min-h-screen pb-20">
      <header className="sticky top-0 z-10 border-b border-slate-800 bg-slate-950/90 px-4 py-3 backdrop-blur">
        <h1 className="text-lg font-bold tracking-tight text-indigo-400">MyMovieLib</h1>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-4">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/search" element={<Search />} />
          <Route path="/lists" element={<MyLists />} />
          <Route path="/account" element={<Account />} />
          <Route path="/movies/:id" element={<MovieDetails />} />
        </Routes>
      </main>
      <BottomNav />
    </div>
  );
}
