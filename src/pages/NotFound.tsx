import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#FBF5EC] text-[#241612] flex flex-col">
      <Navbar variant="landing" />
      <main className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <p className="font-mono text-sm font-semibold text-[#7A1F2B]">404</p>
        <h1 className="mt-2 font-display text-3xl font-bold text-[#241612]">Page not found</h1>
        <p className="mt-2 text-sm text-[#5C4740] max-w-md">
          The CreditGuard route you requested does not exist. Return to the home page or open the underwriting console.
        </p>
        <div className="mt-6 flex items-center gap-3">
          <Link
            to="/"
            className="px-4 py-2 text-sm font-semibold text-white bg-[#7A1F2B] hover:bg-[#641822] rounded-xl transition-colors"
          >
            Back to Home
          </Link>
          <Link
            to="/lender"
            className="px-4 py-2 text-sm font-semibold text-[#241612] bg-white border border-[#E2D6C5] hover:bg-[#F5EDE0] rounded-xl transition-colors"
          >
            Underwriting Console
          </Link>
        </div>
      </main>
    </div>
  );
}
