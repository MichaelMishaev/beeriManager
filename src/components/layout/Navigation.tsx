'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion } from 'framer-motion'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { ArrowLeft, Menu, X, Home, Users, HelpCircle, LogOut, LogIn, Phone, MessageCircle, ClipboardList, Plus, ListChecks, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LanguageSwitcher } from '@/components/ui/language-switcher'
import { InstallButton } from '@/components/pwa/InstallButton'
import { ContactsDialog } from '@/components/features/contacts/ContactsDialog'
import { NotificationBell } from '@/components/layout/NotificationBell'
import { NotificationSubscription } from '@/components/pwa/NotificationSubscription'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { logger } from '@/lib/logger'
import { trackNavigation, trackEvent, EventCategory, EventAction, UserType } from '@/lib/analytics'
import { useAuthSession } from '@/hooks/useAuthSession'
import { useGoBack } from '@/hooks/useGoBack'

// Navigation items - simplified menu
function useNavItems() {
  const t = useTranslations('navigation')

  return {
    committee: [
      { href: '/admin', label: t('adminHome'), icon: Home },
      { href: '/', label: t('parentsHome'), icon: Users },
      { href: '/groups/explanation', label: t('groups'), icon: MessageCircle },
      { href: '/help', label: t('help'), icon: HelpCircle },
    ]
  }
}

// The home page has nowhere to go back to, and every admin page has a back
// button of its own.
const HAS_NO_BAR_BACK = /^(\/[a-z]{2})?\/?$|^\/[a-z]{2}\/admin(\/|$)/

export function Navigation() {
  const [isOpen, setIsOpen] = useState(false)
  const [settings, setSettings] = useState<{ committee_name?: string; school_name?: string } | null>(null)
  const pathname = usePathname()
  const t = useTranslations('common')
  const tAuth = useTranslations('auth')
  const tNav = useTranslations('navigation')
  const navItems = useNavItems()
  const { isAdmin: isAuthenticated } = useAuthSession()
  const goBack = useGoBack()
  // Every page below the home page: an installed app has no browser toolbar.
  const showBack = !HAS_NO_BAR_BACK.test(pathname)

  useEffect(() => {
    fetchSettings()
  }, [])

  async function fetchSettings() {
    try {
      const response = await fetch('/api/settings')
      const data = await response.json()
      if (data.success && data.data) {
        setSettings(data.data)
      }
    } catch (error) {
      console.error('Error fetching settings:', error)
    }
  }

  const handleNavClick = (href: string, label: string) => {
    logger.userAction('Navigate from menu', { to: href, label })
    trackNavigation(href, pathname, 'Navigation')
    setIsOpen(false)
  }

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
      trackEvent({
        category: EventCategory.AUTH,
        action: EventAction.LOGOUT,
        label: 'Logout from navigation',
        userType: UserType.USER,
        componentName: 'Navigation',
        metadata: { from: pathname },
      })
      window.location.href = '/'
    } catch (error) {
      logger.error('Logout failed', { error })
      trackEvent({
        category: EventCategory.AUTH,
        action: EventAction.LOGOUT,
        label: 'Logout failed',
        userType: UserType.USER,
        componentName: 'Navigation',
        metadata: { from: pathname, error: error instanceof Error ? error.message : 'unknown_error' },
      })
    }
  }

  const isActive = (href: string) => {
    if (href === '/' || href === '/admin') return pathname === href
    return pathname.startsWith(href)
  }

  const items = isAuthenticated ? navItems.committee : []

  // The landing page has its own top bar. With both, one is drawn over the
  // other and neither the logo nor the menu can be reached.
  if (/^\/[a-z]{2}\/landing\/?$/.test(pathname)) return null

  return (
    <nav className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto px-4">
        <div className="flex h-16 items-center justify-between">
          {/* Logo/Title, Language Switcher & Install Button */}
          <div className="flex items-center gap-3">
            {showBack && (
              <button
                type="button"
                aria-label={tNav('back')}
                onClick={goBack}
                className="-me-2 -ms-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted active:scale-95"
              >
                {/* Points to the reading direction's start: right in Hebrew. */}
                <ArrowLeft aria-hidden="true" className="h-5 w-5 rtl:rotate-180" />
              </button>
            )}
            <Link
              href={isAuthenticated ? "/admin" : "/"}
              className="flex items-center gap-3 min-w-0 min-h-[44px] flex-shrink"
              onClick={() => handleNavClick(isAuthenticated ? '/admin' : '/', 'בית')}
            >
              {/* Logo Image */}
              <div className="relative flex-shrink-0">
                <Image
                  src="/logo-small.png"
                  alt="לוגו בארי נתניה"
                  width={80}
                  height={32}
                  className="h-8 w-auto md:h-10 md:w-auto"
                  priority
                />
              </div>
              {/* Title - Hidden on mobile to save space */}
              <div className="hidden sm:flex flex-col items-start min-w-0">
                <span className="text-base md:text-lg font-bold">
                  {settings?.school_name ? `${settings.school_name}` : 'בארי נתניה'}
                </span>
                <span className="text-[8px] md:text-[10px] text-muted-foreground leading-tight truncate max-w-[140px] md:max-w-[200px]">
                  {settings?.committee_name && settings?.school_name
                    ? `${settings.committee_name}`
                    : 'הנהגה הורית'}
                </span>
              </div>
            </Link>
            {/* Desktop: Language Switcher & PWA Install */}
            <div className="hidden md:flex items-center gap-2">
              <LanguageSwitcher variant="full" />
              <InstallButton variant="compact" />
            </div>
          </div>

          {/* Desktop Navigation - Redesigned with proper grouping */}
          <div className="hidden md:flex md:items-center">
            {/* Primary Navigation Group */}
            <div className="flex items-center bg-muted/50 rounded-lg p-1 gap-1">
              {items.map((item) => {
                const Icon = item.icon
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => handleNavClick(item.href, item.label)}
                    className={cn(
                      'relative flex items-center gap-2 px-3 py-1.5 text-sm font-medium rounded-md transition-colors',
                      isActive(item.href)
                        ? 'text-foreground'
                        : 'text-muted-foreground hover:text-foreground hover:bg-background/50'
                    )}
                  >
                    {/* Shared layoutId → the active pill glides between tabs on route change */}
                    {isActive(item.href) && (
                      <motion.span
                        layoutId="nav-active-pill"
                        className="absolute inset-0 rounded-md bg-background shadow-sm"
                        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                      />
                    )}
                    <Icon className="relative h-4 w-4" />
                    <span className="relative">{item.label}</span>
                  </Link>
                )
              })}

              {/* Grocery Lists menu - inside primary nav */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    className={cn(
                      'flex items-center gap-1.5 px-3 min-h-[44px] text-sm font-medium rounded-md transition-all',
                      pathname.startsWith('/grocery') || pathname.startsWith('/my-grocery')
                        ? 'bg-background text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground hover:bg-background/50'
                    )}
                  >
                    <ClipboardList className="h-4 w-4" />
                    <span>{tNav('groceryLists')}</span>
                    <ChevronDown className="h-3 w-3 opacity-60" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem asChild>
                    <Link
                      href="/grocery"
                      onClick={() => handleNavClick('/grocery', tNav('groceryList'))}
                      className="flex items-center gap-2"
                    >
                      <Plus className="h-4 w-4 text-green-600" />
                      <span>{tNav('createNewList')}</span>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link
                      href="/my-grocery"
                      onClick={() => handleNavClick('/my-grocery', tNav('myGrocery'))}
                      className="flex items-center gap-2"
                    >
                      <ListChecks className="h-4 w-4 text-blue-600" />
                      <span>{tNav('myLists')}</span>
                    </Link>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            {/* Divider */}
            <div className="h-6 w-px bg-border mx-3" />

            {/* Actions Group */}
            <div className="flex items-center gap-1">
              {/* Notifications */}
              {isAuthenticated && pathname.includes('/admin') ? (
                <NotificationBell />
              ) : (
                <NotificationSubscription />
              )}

              {/* Contacts Button */}
              <ContactsDialog>
                <Button
                  variant="ghost"
                  size="sm"
                  className="flex items-center gap-2 h-9"
                >
                  <Phone className="h-4 w-4" />
                  <span className="hidden lg:inline">{t('contactsLabel')}</span>
                </Button>
              </ContactsDialog>
            </div>

            {/* Divider */}
            <div className="h-6 w-px bg-border mx-3" />

            {/* Auth Action */}
            {isAuthenticated ? (
              <Button
                variant="outline"
                size="sm"
                onClick={handleLogout}
                className="flex items-center gap-2 h-9 text-muted-foreground hover:text-destructive hover:border-destructive/50"
              >
                <LogOut className="h-4 w-4" />
                {tAuth('logout')}
              </Button>
            ) : (
              <Button
                variant="default"
                size="sm"
                asChild
                className="flex items-center gap-2 h-9"
              >
                <Link href="/login">
                  <LogIn className="h-4 w-4" />
                  {t('committeeLogin')}
                </Link>
              </Button>
            )}
          </div>

          {/* Mobile - Quick Actions & Menu Button */}
          <div className="flex items-center gap-0.5 md:hidden">
            {/* Grocery Lists Dropdown - Single Entry Point */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="flex items-center gap-1 px-2 h-11 border-0 outline-none focus:outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
                  aria-label={tNav('groceryLists')}
                >
                  <ClipboardList className="h-5 w-5" />
                  <span className="text-xs font-medium">{tNav('lists')}</span>
                  <ChevronDown className="h-3 w-3 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem asChild>
                  <Link
                    href="/grocery"
                    onClick={() => handleNavClick('/grocery', tNav('groceryList'))}
                    className="flex items-center gap-2 cursor-pointer"
                  >
                    <Plus className="h-4 w-4 text-green-600" />
                    <span>{tNav('createNewList')}</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link
                    href="/my-grocery"
                    onClick={() => handleNavClick('/my-grocery', tNav('myGrocery'))}
                    className="flex items-center gap-2 cursor-pointer"
                  >
                    <ListChecks className="h-4 w-4 text-blue-600" />
                    <span>{tNav('myLists')}</span>
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Language Switcher */}
            <LanguageSwitcher variant="compact" />

            {/* Hamburger Menu Button */}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                setIsOpen(!isOpen)
                logger.userAction('Toggle mobile menu', { isOpen: !isOpen })
              }}
              aria-label={isOpen ? tNav('closeMenu') : tNav('openMenu')}
              aria-expanded={isOpen}
            >
              {/* Icon swap: rotate + fade instead of a hard cut */}
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={isOpen ? 'close' : 'open'}
                  className="inline-flex"
                  initial={{ rotate: -90, opacity: 0 }}
                  animate={{ rotate: 0, opacity: 1 }}
                  exit={{ rotate: 90, opacity: 0 }}
                  transition={{ duration: 0.15 }}
                >
                  {isOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
                </motion.span>
              </AnimatePresence>
            </Button>
          </div>
        </div>

        {/* Mobile Navigation */}
        <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            key="mobile-menu"
            className="md:hidden overflow-hidden"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ height: { duration: 0.3, ease: [0.16, 1, 0.3, 1] }, opacity: { duration: 0.2 } }}
          >
          <div className="py-4 space-y-3">
            {isAuthenticated ? (
              <>
                {items.map((item) => {
                  const Icon = item.icon
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => handleNavClick(item.href, item.label)}
                      className={cn(
                        'flex items-center gap-3 px-4 py-3 text-base font-medium rounded-md transition-colors',
                        isActive(item.href)
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                      )}
                    >
                      <Icon className="h-5 w-5" />
                      {item.label}
                    </Link>
                  )
                })}

                {/* Install PWA Button - Prominent */}
                <div className="px-4 py-2">
                  <InstallButton variant="full" />
                </div>

                {/* Logout */}
                <div className="pt-2 border-t">
                  <button
                    onClick={handleLogout}
                    className="flex items-center gap-3 px-4 py-3 text-base font-medium rounded-md transition-colors text-muted-foreground hover:bg-accent hover:text-accent-foreground w-full"
                  >
                    <LogOut className="h-5 w-5" />
                    {tAuth('logout')}
                  </button>
                </div>
              </>
            ) : (
              <>
                {/* Install PWA Button - Prominent */}
                <div className="px-4 py-2">
                  <InstallButton variant="full" />
                </div>

                {/* Login Button */}
                <Link
                  href="/login"
                  onClick={() => handleNavClick('/login', t('committeeLogin'))}
                  className="flex items-center gap-3 px-4 py-3 text-base font-medium rounded-md transition-colors text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                >
                  <LogIn className="h-5 w-5" />
                  {t('committeeLogin')}
                </Link>
              </>
            )}

            {/* Contacts Button (moved into menu) */}
            <div className="px-4 pt-1">
              <ContactsDialog>
                <Button
                  variant="ghost"
                  className="flex w-full justify-start items-center gap-3 text-base font-medium"
                >
                  <Phone className="h-5 w-5" />
                  {t('contactsLabel')}
                </Button>
              </ContactsDialog>
            </div>

            {/* Notifications with label */}
            <div className="px-4 pt-2 border-t mt-2">
              <div className="flex items-center gap-3 py-2">
                {isAuthenticated && pathname.includes('/admin') ? (
                  <NotificationBell />
                ) : (
                  <NotificationSubscription />
                )}
              </div>
            </div>
          </div>
          </motion.div>
        )}
        </AnimatePresence>
      </div>
    </nav>
  )
}