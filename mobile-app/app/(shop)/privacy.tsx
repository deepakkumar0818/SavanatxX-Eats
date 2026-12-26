import { PRIVACY } from '@site/content/policies'
import { PolicyPage } from '@/shop/policy'

const APP = [{ heading: 'In the app', text: ['Your login, your last delivery address and the phone numbers you entered are kept encrypted on this phone. Logging out removes the login and the address.', 'The camera is only used to read the QR code of a table, and no picture is stored. Your position is only asked for when you tap "Detect".', 'If you switch on notifications, we store the address of this phone for messages about your own orders. You can switch them off in your account at any time.'] }]
export default function Privacy() { return <PolicyPage policy={PRIVACY} more={APP} /> }
