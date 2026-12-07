import { lazy, Suspense } from 'react';
import { Route, Routes, Link } from 'react-router-dom';
import Layout from './components/Layout';
import { RequireAuth } from './components/Guards';
import { Spinner, Empty } from './components/ui';
import Home from './pages/Home';
import Products from './pages/Products';
import ProductDetail from './pages/ProductDetail';
import Cart from './pages/Cart';
import { Login, Register, Forgot, Reset } from './pages/Auth';
// code-splitting: heavier, less-visited areas load on demand
const Checkout = lazy(() => import('./pages/Checkout'));
const Account = lazy(() => import('./pages/account/Account'));
const Admin = lazy(() => import('./pages/admin/Admin'));
const NotFound = () => <Empty title="Page not found"><Link to="/" className="btn mt">Back to home</Link></Empty>;

export default function App() {
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="products" element={<Products />} />
          <Route path="products/:slug" element={<ProductDetail />} />
          <Route path="cart" element={<Cart />} />
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="forgot-password" element={<Forgot />} />
          <Route path="reset-password/:token" element={<Reset />} />
          <Route path="checkout" element={<RequireAuth><Checkout /></RequireAuth>} />
          <Route path="account/*" element={<RequireAuth><Account /></RequireAuth>} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="admin/*" element={<RequireAuth admin><Admin /></RequireAuth>} />
      </Routes>
    </Suspense>
  );
}
