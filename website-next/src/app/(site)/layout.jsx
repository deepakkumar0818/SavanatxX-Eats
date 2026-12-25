import '../globals.css';
import SiteShell from '../../components/SiteShell/SiteShell';
import StoreContextProvider from '../../context/StoreContextProvider';
import '../../components/home/home.css';
import '../../views/Pages/Pages.css';
import { getMenu, getOffers } from '../../utils/menuData';

export const revalidate = 60;

export default async function SiteLayout({ children }) {
  const [menu, offers] = await Promise.all([getMenu(), getOffers()]);
  return (
    <StoreContextProvider initialFoodList={menu} offers={offers}>
      <SiteShell>{children}</SiteShell>
    </StoreContextProvider>
  );
}
