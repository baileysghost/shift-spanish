import type {Metadata,Viewport} from 'next';
import './style.css';
export const metadata:Metadata={title:'Shift Spanish',description:'Restaurant Spanish, one shift at a time.',manifest:'/manifest.webmanifest',appleWebApp:{capable:true,title:'Shift Spanish',statusBarStyle:'default'},icons:{apple:'/icon-192.png'}};
export const viewport:Viewport={width:'device-width',initialScale:1,themeColor:'#104739'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
