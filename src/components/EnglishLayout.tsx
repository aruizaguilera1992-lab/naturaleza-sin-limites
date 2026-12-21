import { Outlet } from 'react-router-dom';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { WhatsAppButton } from '@/components/WhatsAppButton';
import { ScrollToTop } from '@/components/ScrollToTop';

export function EnglishLayout() {
  return <div className="min-h-screen overflow-x-hidden bg-background">
    <Navbar />
    <main><Outlet /></main>
    <Footer />
    <WhatsAppButton />
    <ScrollToTop />
  </div>;
}