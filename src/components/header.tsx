import { Link } from "react-router-dom";
import { CitySearch } from "./city-search";
import { ThemeToggle } from "./theme-toggle";
import { useTheme } from "@/context/theme-provider";

export function Header() {
  const { theme } = useTheme();

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
  <div className="container mx-auto flex h-16 items-center justify-between px-4 sm:px-6 lg:px-8">
    {/* Logo / Brand */}
    <Link
      to="/"
      className="text-xl font-semibold tracking-tight hover:opacity-80 transition-opacity"
      aria-label="Go to homepage"
    >
      AstroWeather
    </Link>

    {/* Right Controls */}
    <div className="flex items-center gap-3 sm:gap-4">
      <CitySearch />
      <ThemeToggle />
    </div>
  </div>
</header>

  );
}
