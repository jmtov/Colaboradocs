import type { LucideIcon } from 'lucide-solid';
import BookOpenIcon from 'lucide-solid/icons/book-open';
import BuildingIcon from 'lucide-solid/icons/building';
import CompassIcon from 'lucide-solid/icons/compass';
import DropletIcon from 'lucide-solid/icons/droplet';
import FlameIcon from 'lucide-solid/icons/flame';
import GraduationCapIcon from 'lucide-solid/icons/graduation-cap';
import HandshakeIcon from 'lucide-solid/icons/handshake';
import HeartIcon from 'lucide-solid/icons/heart';
import HouseIcon from 'lucide-solid/icons/house';
import LandmarkIcon from 'lucide-solid/icons/landmark';
import LaptopIcon from 'lucide-solid/icons/laptop';
import LeafIcon from 'lucide-solid/icons/leaf';
import MapPinIcon from 'lucide-solid/icons/map-pin';
import MegaphoneIcon from 'lucide-solid/icons/megaphone';
import MessageCircleIcon from 'lucide-solid/icons/message-circle';
import MountainIcon from 'lucide-solid/icons/mountain';
import RadioIcon from 'lucide-solid/icons/radio';
import ScaleIcon from 'lucide-solid/icons/scale';
import ShieldIcon from 'lucide-solid/icons/shield';
import SproutIcon from 'lucide-solid/icons/sprout';
import StoreIcon from 'lucide-solid/icons/store';
import TractorIcon from 'lucide-solid/icons/tractor';
import UsersIcon from 'lucide-solid/icons/users';
import VoteIcon from 'lucide-solid/icons/vote';
import WrenchIcon from 'lucide-solid/icons/wrench';

/**
 * Los iconos que puede llevar una etiqueta, por nombre (el que se guarda). Los nombres son los de lucide y,
 * donde coinciden, los del registro de iconos de las presentaciones: así se pueden atar después.
 */
export const LABEL_ICONS: Record<string, { name: string; icon: LucideIcon }> = {
  droplet: { name: 'Gota', icon: DropletIcon },
  sprout: { name: 'Brote', icon: SproutIcon },
  leaf: { name: 'Hoja', icon: LeafIcon },
  mountain: { name: 'Montaña', icon: MountainIcon },
  tractor: { name: 'Tractor', icon: TractorIcon },
  house: { name: 'Casa', icon: HouseIcon },
  shield: { name: 'Escudo', icon: ShieldIcon },
  scale: { name: 'Balanza', icon: ScaleIcon },
  landmark: { name: 'Institución', icon: LandmarkIcon },
  vote: { name: 'Voto', icon: VoteIcon },
  'graduation-cap': { name: 'Formación', icon: GraduationCapIcon },
  'book-open': { name: 'Libro', icon: BookOpenIcon },
  megaphone: { name: 'Megáfono', icon: MegaphoneIcon },
  radio: { name: 'Radio', icon: RadioIcon },
  laptop: { name: 'Portátil', icon: LaptopIcon },
  'message-circle': { name: 'Conversación', icon: MessageCircleIcon },
  users: { name: 'Personas', icon: UsersIcon },
  handshake: { name: 'Acuerdo', icon: HandshakeIcon },
  heart: { name: 'Corazón', icon: HeartIcon },
  flame: { name: 'Llama', icon: FlameIcon },
  compass: { name: 'Brújula', icon: CompassIcon },
  'map-pin': { name: 'Lugar', icon: MapPinIcon },
  building: { name: 'Edificio', icon: BuildingIcon },
  store: { name: 'Tienda', icon: StoreIcon },
  wrench: { name: 'Herramienta', icon: WrenchIcon },
};
