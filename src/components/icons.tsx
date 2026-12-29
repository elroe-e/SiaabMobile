import { HugeiconsIcon, type HugeiconsProps, type IconSvgElement } from '@hugeicons/react'
import {
  ArrowDown01Icon, ArrowLeft02Icon, ArrowRight02Icon, ArrowUpRight01Icon, BatteryCharging01Icon, BubbleChatIcon, CalendarCheckIcon, CalendarClockIcon,
  CallIcon, Camera01Icon, Cancel01Icon, Clock01Icon, ComputerIcon, CpuIcon, CreditCardIcon, DashboardSquare01Icon, DiscountTag01Icon, Exchange01Icon,
  FavouriteIcon, GitCompareIcon, HardDriveIcon, HelpCircleIcon, Home01Icon, Location01Icon, Menu01Icon, MinusSignIcon, Moon02Icon, PackageDeliveredIcon,
  PlusSignIcon, Search01Icon, Share08Icon, ShieldCheckIcon, ShoppingCart01Icon, SlidersHorizontalIcon, SmartPhone01Icon, SparklesIcon, StarIcon,
  Sun03Icon, Tick02Icon, UserIcon,
} from '@hugeicons/core-free-icons'

// The storefront's icons: the free, MIT-licensed Hugeicons set. Every icon the shop uses is picked here.
const icon = (shape: IconSvgElement) => function Icon({ size = 24, strokeWidth = 1.75, ...props }: Omit<HugeiconsProps, 'icon' | 'ref'>) {
  return <HugeiconsIcon icon={shape} size={size} strokeWidth={strokeWidth} aria-hidden="true" {...props} />
}

export const ArrowLeft = icon(ArrowLeft02Icon)
export const ArrowRight = icon(ArrowRight02Icon)
export const ArrowUpRight = icon(ArrowUpRight01Icon)
export const BatteryCharging = icon(BatteryCharging01Icon)
export const CalendarCheck = icon(CalendarCheckIcon)
export const CalendarClock = icon(CalendarClockIcon)
export const Camera = icon(Camera01Icon)
export const Check = icon(Tick02Icon)
export const ChevronDown = icon(ArrowDown01Icon)
export const CircleHelp = icon(HelpCircleIcon)
export const Clock3 = icon(Clock01Icon)
export const Cpu = icon(CpuIcon)
export const CreditCard = icon(CreditCardIcon)
export const DealTag = icon(DiscountTag01Icon)
export const GitCompare = icon(GitCompareIcon)
export const HardDrive = icon(HardDriveIcon)
export const Heart = icon(FavouriteIcon)
export const House = icon(Home01Icon)
export const LayoutGrid = icon(DashboardSquare01Icon)
export const MapPin = icon(Location01Icon)
export const Menu = icon(Menu01Icon)
export const MessageCircle = icon(BubbleChatIcon)
export const Minus = icon(MinusSignIcon)
export const Monitor = icon(ComputerIcon)
export const Moon = icon(Moon02Icon)
export const PackageCheck = icon(PackageDeliveredIcon)
export const PhoneCall = icon(CallIcon)
export const Plus = icon(PlusSignIcon)
export const Repeat = icon(Exchange01Icon)
export const Search = icon(Search01Icon)
export const Share2 = icon(Share08Icon)
export const ShieldCheck = icon(ShieldCheckIcon)
export const ShoppingCart = icon(ShoppingCart01Icon)
export const SlidersHorizontal = icon(SlidersHorizontalIcon)
export const Smartphone = icon(SmartPhone01Icon)
export const Sparkles = icon(SparklesIcon)
export const Star = icon(StarIcon)
export const Sun = icon(Sun03Icon)
export const UserRound = icon(UserIcon)
export const X = icon(Cancel01Icon)
