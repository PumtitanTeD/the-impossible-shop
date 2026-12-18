import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { FeedbackProvider } from './components/Feedback';
import { ShopLayout } from './components/ShopLayout';
import { HomePage } from './pages/HomePage';
import { MarketPage } from './pages/MarketPage';
import { ProductPage } from './pages/ProductPage';
import { WishlistPage, CollectionPage, CreatorPage } from './pages/PersonalPages';
import { Phase5Layout } from './features/phase5/Phase5Layout';
import { WalletPage } from './features/phase5/WalletPage';
import { TradingPage } from './features/phase5/TradingPage';
import { SubmissionPage } from './features/phase5/SubmissionPage';
import { CommunityPage } from './features/phase5/CommunityPage';
import { AdminPage } from './pages/AdminPage';
import { EmptyState } from './components/EmptyState';
import { AuthPage } from './pages/AuthPage';
import { AuthActionPage } from './pages/AuthActionPage';
import { ProfilePage } from './pages/ProfilePage';
import { AccountLayout } from './features/account/AccountLayout';
import { useShop } from './store/useShop';
import { staticShowcase } from './config/staticShowcase';
import { StaticUnavailablePage } from './pages/StaticUnavailablePage';
import { StaticWishlistPage } from './pages/StaticWishlistPage';
import { SearchPage } from './pages/SearchPage';
import { StaticAuthPage } from './pages/StaticAuthPage';
import { StaticPasswordRecoveryPage } from './pages/StaticPasswordRecoveryPage';
import { StaticProfilePage } from './pages/StaticProfilePage';
import { StaticAccountSettingsPage } from './pages/StaticAccountSettingsPage';
import { StaticAccountLayout } from './features/account/StaticAccountLayout';
import { StaticRequireAuth } from './features/account/StaticRequireAuth';
import { CommunityGalleryPage, CommunityDetailPage } from './pages/CommunityGalleryPage';
import { CommunitySubmitPage, MyCommunitySubmissionsPage } from './pages/CommunitySubmissionPages';
import { CommunityModerationPage } from './pages/CommunityModerationPage';
import { CreatorDirectoryPage, CreatorProfilePage, CreatorSettingsPage } from './pages/CreatorHubPages';
import './styles.css';
import './home.css';
import './market.css';
import './product.css';
import './account.css';
import './auth.css';
import './static-account.css';
import './catalog.css';
import './community.css';
import './phase5.css';

function RequireAuth({ admin = false }: { admin?: boolean }) {
  const identity = useShop(state => state.identity);
  const location = useLocation();
  if (!identity) return <Navigate to="/login" replace state={{ from: location.pathname + location.search + location.hash }}/>;
  if (admin && identity.role !== 'ADMIN') return <EmptyState title="Access denied" text="An Admin account is required for this page." href="/" action="Back home"/>;
  return <Outlet/>;
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode><BrowserRouter><FeedbackProvider><Routes>
    <Route element={<ShopLayout/>}>
      <Route path="/" element={<HomePage/>}/>
      <Route path="/markets/:marketId" element={<MarketPage/>}/>
      <Route path="/products/:productId" element={<ProductPage/>}/>
      <Route path="/search" element={<SearchPage/>}/>
      {staticShowcase ? <>
        <Route path="/creators" element={<CreatorDirectoryPage/>}/>
        <Route path="/creators/:creatorId" element={<CreatorProfilePage/>}/>
        <Route path="/community" element={<CommunityGalleryPage/>}/>
        <Route path="/community/:submissionId" element={<CommunityDetailPage/>}/>
        <Route path="/submit" element={<CommunitySubmitPage/>}/>
        <Route path="/wishlist" element={<StaticWishlistPage/>}/>
        <Route path="/collection" element={<StaticUnavailablePage section="Collection"/>}/>
        <Route element={<StaticRequireAuth/>}>
          <Route path="/my-submissions" element={<MyCommunitySubmissionsPage/>}/>
          <Route path="/my-submissions/:submissionId" element={<MyCommunitySubmissionsPage/>}/>
          <Route path="/community/moderation" element={<CommunityModerationPage/>}/>
          <Route path="/following" element={<CreatorDirectoryPage mode="following"/>}/>
          <Route path="/creator/settings" element={<CreatorSettingsPage/>}/>
        </Route>
        <Route element={<StaticAccountLayout/>}>
          <Route path="/profile" element={<StaticProfilePage/>}/>
          <Route element={<StaticRequireAuth/>}><Route path="/account/settings" element={<StaticAccountSettingsPage/>}/></Route>
        </Route>
        <Route path="/wallet" element={<StaticUnavailablePage section="Wallet"/>}/>
        <Route path="/trading" element={<StaticUnavailablePage section="Trading"/>}/>
        <Route path="/login" element={<StaticAuthPage mode="login"/>}/>
        <Route path="/register" element={<StaticAuthPage mode="register"/>}/>
        <Route path="/verify-email" element={<StaticUnavailablePage section="Email verification"/>}/>
        <Route path="/forgot-password" element={<StaticPasswordRecoveryPage mode="request"/>}/>
        <Route path="/reset-password" element={<StaticPasswordRecoveryPage mode="reset"/>}/>
        <Route path="/admin" element={<StaticUnavailablePage section="Admin"/>}/>
      </> : <>
        <Route path="/creators/:creatorId" element={<CreatorPage/>}/>
        <Route path="/community" element={<CommunityPage/>}/>
        <Route path="/login" element={<AuthPage mode="login"/>}/>
        <Route path="/register" element={<AuthPage mode="register"/>}/>
        <Route path="/verify-email" element={<AuthActionPage mode="verify"/>}/>
        <Route path="/forgot-password" element={<AuthActionPage mode="forgot"/>}/>
        <Route path="/reset-password" element={<AuthActionPage mode="reset"/>}/>
        <Route element={<RequireAuth/>}>
          <Route element={<AccountLayout/>}>
            <Route path="/wishlist" element={<WishlistPage/>}/>
            <Route path="/collection" element={<CollectionPage/>}/>
            <Route path="/profile" element={<ProfilePage/>}/>
          </Route>
          <Route element={<Phase5Layout/>}>
            <Route path="/wallet" element={<WalletPage/>}/>
            <Route path="/trading" element={<TradingPage/>}/>
            <Route path="/submit" element={<SubmissionPage/>}/>
          </Route>
        </Route>
        <Route element={<RequireAuth admin/>}><Route path="/admin" element={<AdminPage/>}/></Route>
      </>}
      <Route path="*" element={<EmptyState title="Page not found" text="This path leads nowhere in this universe."/>}/>
    </Route>
  </Routes></FeedbackProvider></BrowserRouter></React.StrictMode>,
);
