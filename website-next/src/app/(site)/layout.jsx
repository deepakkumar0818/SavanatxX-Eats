import '../globals.css';
import SiteShell from '../../components/SiteShell/SiteShell';
import StoreContextProvider from '../../context/StoreContextProvider';
import '../../components/home/home.css';
import '../../views/Pages/Pages.css';
import { OFFERS } from '../../server/config/offers.js';
import { getMenu } from '../../utils/menuData';

export const revalidate = 60;

export default async function SiteLayout({ children }) {
  return (
    <StoreContextProvider initialFoodList={await getMenu()} offers={OFFERS}>
      <SiteShell>{children}</SiteShell>
    </StoreContextProvider>
  );
}
