'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { HeaderCartLink } from './shop/ShopifyCart';
import { SearchForm } from './shop/SearchForm';

export type NavDepartment = { title: string; href: string; children: { title: string; href: string }[] };
export type NavBrand = { title: string; href: string };

type MenuName = 'shop' | 'materials' | 'mobile' | null;

export default function SiteHeader({ departments, brands }: { departments: NavDepartment[]; brands: NavBrand[] }) {
  const [openMenu, setOpenMenu] = useState<MenuName>(null);
  const headerRef = useRef<HTMLElement>(null);
  const mobileToggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const mobileWasOpen = Boolean(headerRef.current?.querySelector('#mobile-navigation'));
        setOpenMenu(null);
        if (mobileWasOpen) mobileToggleRef.current?.focus();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) setOpenMenu(null);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, []);

  const toggle = (menu: Exclude<MenuName, null | 'mobile'>) => setOpenMenu((current) => (current === menu ? null : menu));
  const close = () => setOpenMenu(null);
  const lighting = departments.find((department) => department.title.toLowerCase().startsWith('lighting'));

  return (
    <header className="site-header" ref={headerRef}>
      <Link className="brand" href="/" aria-label="Qutlas home" onClick={close}><img src="/icon_logo.png" alt="Qutlas" /></Link>

      <nav className="desktop-nav" aria-label="Main navigation">
        <div className="nav-group">
          <button type="button" className="nav-trigger" aria-expanded={openMenu === 'shop'} aria-controls="shop-menu" onClick={() => toggle('shop')}>Shop <span className="dropdown-chevron" aria-hidden="true" /></button>
          {openMenu === 'shop' && (
            <div className="nav-mega" id="shop-menu">
              <div className="nav-mega-departments">
                {departments.map((department) => (
                  <div key={department.href}>
                    <Link className="nav-mega-title" href={department.href} onClick={close}>{department.title}</Link>
                    {department.children.slice(0, 6).map((child) => <Link key={child.href} href={child.href} onClick={close}>{child.title}</Link>)}
                  </div>
                ))}
              </div>
              <div className="nav-mega-side">
                <p className="nav-mega-label">Brands</p>
                {brands.map((brand) => <Link key={brand.href} href={brand.href} onClick={close}>{brand.title}</Link>)}
                <Link className="nav-mega-all" href="/shop" onClick={close}>All products</Link>
              </div>
            </div>
          )}
        </div>
        {lighting && <Link href={lighting.href} onClick={close}>Lighting</Link>}
        <div className="nav-group">
          <button type="button" className="nav-trigger" aria-expanded={openMenu === 'materials'} aria-controls="materials-menu" onClick={() => toggle('materials')}>Steel, wood and granite <span className="dropdown-chevron" aria-hidden="true" /></button>
          {openMenu === 'materials' && (
            <div className="nav-popover" id="materials-menu">
              <Link href="/materials/steel" onClick={close}>Steel cut to size</Link>
              <Link href="/materials/wood" onClick={close}>Wood</Link>
              <Link href="/materials/granite" onClick={close}>Granite</Link>
              <Link className="popover-all" href="/project" onClick={close}>Send a requirement</Link>
            </div>
          )}
        </div>
        <Link href="/business" onClick={close}>Trade</Link>
      </nav>

      <SearchForm id="header-search" className="header-search" buttonLabel="Search" />
      <HeaderCartLink onClick={close} />
      <button ref={mobileToggleRef} type="button" className={`mobile-menu-toggle ${openMenu === 'mobile' ? 'open' : ''}`} aria-label={openMenu === 'mobile' ? 'Close menu' : 'Open menu'} aria-expanded={openMenu === 'mobile'} aria-controls="mobile-navigation" onClick={() => setOpenMenu((current) => (current === 'mobile' ? null : 'mobile'))}><span></span><span></span><span></span></button>

      {openMenu === 'mobile' && (
        <nav className="mobile-navigation" id="mobile-navigation" aria-label="Mobile navigation">
          <SearchForm id="mobile-search" className="mobile-search" buttonLabel="Search" />
          <details open><summary>Shop</summary><div>
            {departments.map((department) => <Link href={department.href} key={department.href} onClick={close}>{department.title}</Link>)}
            <Link href="/shop" onClick={close}>All products</Link>
          </div></details>
          <details><summary>Brands</summary><div>{brands.map((brand) => <Link href={brand.href} key={brand.href} onClick={close}>{brand.title}</Link>)}</div></details>
          <details><summary>Steel, wood and granite</summary><div>
            <Link href="/materials/steel" onClick={close}>Steel cut to size</Link>
            <Link href="/materials/wood" onClick={close}>Wood</Link>
            <Link href="/materials/granite" onClick={close}>Granite</Link>
            <Link href="/project" onClick={close}>Send a requirement</Link>
          </div></details>
          <Link href="/business" onClick={close}>Trade</Link>
          <Link href="/delivery-and-returns" onClick={close}>Delivery and returns</Link>
          <Link href="/faqs" onClick={close}>Questions</Link>
        </nav>
      )}
    </header>
  );
}
