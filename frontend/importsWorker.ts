import { parseCSV, parseICS } from './imports'

self.onmessage = ({ data }: MessageEvent<{ text: string; source: string }>) => {
  self.postMessage(data.source === 'ICS' ? parseICS(data.text) : parseCSV(data.text, data.source))
}
