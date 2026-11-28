import type { Metadata } from 'next';
import Header from '@/components/navigation/Header';
import Footer from '@/components/navigation/Footer';
import '../public/runtime/styles.css';
export const metadata:Metadata={title:{default:'Math Explained — see the idea, change the model',template:'%s · Math Explained'},description:'Interactive mathematical explanations from counting to calculus. Change a model, see why the method works, and check your understanding.',metadataBase:new URL(process.env.NEXT_PUBLIC_SITE_URL||'https://mathexplained.vercel.app')};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body><a className="skip-link" href="#main">Skip to the mathematics</a><Header/>{children}<Footer/></body></html>}

