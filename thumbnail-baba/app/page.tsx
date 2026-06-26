'use client';

import { useState } from 'react';
import Navbar from '@/components/layout/Navbar';
import Hero from '@/components/home/Hero';
import TemplateGrid from '@/components/home/TemplateGrid';
import Footer from '@/components/layout/Footer';

export default function HomePage() {
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');

  const resetFilters = () => {
    setCategory('all');
    setSearch('');
  };

  return (
    <main className="min-h-screen bg-gray-50">
      <Navbar onResetFilters={resetFilters} />
      <Hero
        onSearch={setSearch}
        onCategory={setCategory}
        activeCategory={category}
      />
      <TemplateGrid category={category} search={search} />
      <Footer />
    </main>
  );
}
