import { useEffect, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import * as Location from 'expo-location'
import { useKept } from './store'
import { card, Entry, G, gradient, Icon, K, Popup, T, Tap } from './ui'

const OSM = 'https://nominatim.openstreetmap.org'
const look = async (path: string) => { const r = await fetch(`${OSM}/${path}&format=json&addressdetails=1`, { headers: { 'Accept-Language': 'en' } }); if (!r.ok) throw new Error('No answer'); return r.json() }

/** "Deliver to" on the menu page. Only a reminder on this phone; the address of an order is entered at checkout. */
export function Area() {
  const area = useKept((s) => s.area)
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  // The phone is asked for its position only after this button was tapped
  const detect = async () => {
    setOpen(false); setBusy(true); setNote('')
    try {
      if (!(await Location.requestForegroundPermissionsAsync()).granted) { setNote('Location access denied'); return }
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
      const { address: a = {} } = await look(`reverse?lat=${coords.latitude}&lon=${coords.longitude}`)
      const place = a.suburb || a.neighbourhood || a.town || a.village
      const city = a.city || a.town || a.state
      useKept.setState({ area: [place, city !== place && city].filter(Boolean).join(', ') || 'Location found' })
    } catch { setNote('Unable to get location') } finally { setBusy(false) }
  }
  return (
    <View style={[{ gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, backgroundColor: K.dark }, gradient(G.dark)]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Tap label='Choose your delivery area' onPress={() => setOpen(true)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: 'rgba(232,183,106,.18)' }}>{busy ? <ActivityIndicator color={K.gold} /> : <Icon name='pin' color={K.gold} />}</View>
          <View style={{ flex: 1 }}><T s={11} c='#c9b5a8'>DELIVER TO</T><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><T s={15} w={600} c={area && !note ? K.white : K.gold} lines={1} style={{ flexShrink: 1 }}>{busy ? 'Detecting location…' : note || area || 'Choose your area'}</T><Icon name='down' size={13} color={K.gold} /></View></View>
        </Tap>
        {!area && !busy && <Tap label='Detect my location' onPress={() => { detect() }} style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 999, backgroundColor: K.gold }}><Icon name='locate' size={15} color={K.dark} /><T s={13} w={600} c={K.dark}>Detect</T></Tap>}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: 8, paddingVertical: 6, paddingHorizontal: 16, borderRadius: 999, backgroundColor: 'rgba(255,255,255,.1)' }}><Icon name='clock' size={15} color='#6fcf7c' /><T s={13} w={500} c={K.white}>25–30 min delivery</T></View>
      {open && <AreaPopup onClose={() => setOpen(false)} onDetect={() => { detect() }} onPick={(name, address) => { setNote(''); useKept.setState(({ areas }) => ({ area: name, areas: [{ name, address }, ...areas.filter((x) => x.address !== address)].slice(0, 5) })); setOpen(false) }} />}
    </View>
  )
}
function AreaPopup({ onClose, onDetect, onPick }: { onClose: () => void; onDetect: () => void; onPick: (name: string, address: string) => void }) {
  const areas = useKept((s) => s.areas)
  const [text, setText] = useState('')
  const [found, setFound] = useState<{ name: string; address: string }[] | null>(null)
  useEffect(() => {
    setFound(null)
    if (text.trim().length < 3) return undefined
    let current = true
    // The map service allows one question per second
    const timer = setTimeout(() => {
      look(`search?q=${encodeURIComponent(text.trim())}&limit=5&countrycodes=in`).then((all: { display_name: string }[]) => { if (current) setFound(all.map((x) => ({ name: x.display_name.split(',')[0], address: x.display_name }))) }).catch(() => { if (current) setFound([]) })
    }, 1000)
    return () => { current = false; clearTimeout(timer) }
  }, [text])
  const list = (rows: { name: string; address: string }[]) => rows.map((x) => <Tap key={x.address} label={x.name} onPress={() => onPick(x.name, x.address)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: K.line }}><Icon name='pin' color={K.maroon} /><View style={{ flex: 1 }}><T s={15} w={600}>{x.name}</T><T s={13} c={K.muted} lines={2}>{x.address}</T></View></Tap>)
  return (
    <Popup sheet title='Select Delivery Location' onClose={onClose}>
      <Entry label='Search for area, street name' placeholder='Search for area, street name...' value={text} onChange={setText} />
      <Tap label='Use current location' onPress={onDetect} style={[card, { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 14, padding: 14 }]}><Icon name='locate' color={K.maroon} /><View><T s={15} w={600} c={K.maroon}>Use Current Location</T><T s={13} c={K.muted}>Using GPS</T></View></Tap>
      {text.trim().length >= 3 ? (found === null ? <T c={K.muted}>Searching…</T> : found.length ? list(found) : <T c={K.muted}>Nothing found.</T>) : areas.length > 0 && <><T s={15} w={600} style={{ marginBottom: 4 }}>Recent areas</T>{list(areas)}</>}
      <T s={12} c={K.muted} style={{ marginTop: 14 }}>Search by OpenStreetMap. The area stays on this phone.</T>
    </Popup>
  )
}
