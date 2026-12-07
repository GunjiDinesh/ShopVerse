import { NavLink, Route, Routes, Navigate } from 'react-router-dom';
import { User, Package, Heart, MapPin, Bell, Star, Clock } from 'lucide-react';
import Profile from './Profile';
import { Orders, OrderDetail } from './Orders';
import { Wishlist, Addresses, Notifications, MyReviews, Recent } from './Misc';
const L = [['', 'Profile', User], ['orders', 'My orders', Package], ['wishlist', 'Wishlist', Heart], ['addresses', 'Addresses', MapPin], ['notifications', 'Notifications', Bell], ['reviews', 'My reviews', Star], ['recent', 'Recently viewed', Clock]];
export default function Account() {
  return (
    <div className="shell">
      <nav className="side card" style={{ padding: 8 }} aria-label="Account">{L.map(([to, n, Icon]) => <NavLink key={to} end={to === ''} to={to === '' ? '/account' : `/account/${to}`}><Icon size={18} /> {n}</NavLink>)}</nav>
      <div style={{ minWidth: 0 }}>
        <Routes>
          <Route index element={<Profile />} /><Route path="orders" element={<Orders />} /><Route path="orders/:id" element={<OrderDetail />} />
          <Route path="wishlist" element={<Wishlist />} /><Route path="addresses" element={<Addresses />} /><Route path="notifications" element={<Notifications />} />
          <Route path="reviews" element={<MyReviews />} /><Route path="recent" element={<Recent />} /><Route path="*" element={<Navigate to="/account" replace />} />
        </Routes>
      </div>
    </div>
  );
}
