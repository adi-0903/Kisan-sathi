import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScreenHeader } from '../components/ScreenHeader';
import { Search, Landmark, ShieldCheck, Wallet, ChevronRight, BadgePercent } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';

type SchemeCategory = 'All' | 'Subsidies' | 'Loans' | 'Insurance';

interface Scheme {
  id: string;
  title: string;
  provider: string;
  category: SchemeCategory;
  description: string;
  eligibility: string[];
  link: string;
  icon: React.ReactNode;
}

const schemes: Scheme[] = [
  {
    id: 'pm-kisan',
    title: 'PM-KISAN Samman Nidhi',
    provider: 'Central Government',
    category: 'Subsidies',
    description: 'Income support of Rs. 6,000 per year in three equal installments to all land holding farmer families.',
    eligibility: ['Small and marginal farmers', 'Valid Aadhaar Linked Bank Account'],
    link: 'https://pmkisan.gov.in/',
    icon: <Wallet className="text-emerald-500" size={24} />
  },
  {
    id: 'pm-fby',
    title: 'PM Fasal Bima Yojana',
    provider: 'Central Government',
    category: 'Insurance',
    description: 'Comprehensive crop insurance coverage against non-preventable natural risks from pre-sowing to post-harvest.',
    eligibility: ['All farmers growing notified crops', 'Loanee and Non-Loanee farmers'],
    link: 'https://pmfby.gov.in/',
    icon: <ShieldCheck className="text-blue-500" size={24} />
  },
  {
    id: 'kcc',
    title: 'Kisan Credit Card (KCC)',
    provider: 'Public Sector Banks',
    category: 'Loans',
    description: 'Affordable credit for agricultural inputs and expenses at subsidized interest rates up to Rs 3 Lakhs.',
    eligibility: ['Individual farmers/Joint borrowers', 'Tenant Farmers, Oral Lessees'],
    link: 'https://www.myscheme.gov.in/schemes/kcc',
    icon: <Landmark className="text-amber-500" size={24} />
  },
  {
    id: 'smam',
    title: 'Sub-Mission on Agricultural Mechanization (SMAM)',
    provider: 'State/Central',
    category: 'Subsidies',
    description: 'Subsidy up to 50-80% for purchasing agricultural machinery and equipment (Tractors, Harvesters, etc).',
    eligibility: ['Valid Farmer ID', 'Small, Marginal, and Women farmers prioritize'],
    link: 'https://agrimachinery.nic.in/',
    icon: <BadgePercent className="text-purple-500" size={24} />
  },
  {
    id: 'pmksy',
    title: 'PM Krishi Sinchayee Yojana',
    provider: 'Central Government',
    category: 'Subsidies',
    description: 'Focuses on creating sources for assured irrigation, improving water use efficiency with micro-irrigation.',
    eligibility: ['All farmers', 'Priority to target groups under Direct Benefit Transfer'],
    link: 'https://pmksy.gov.in/',
    icon: <Landmark className="text-blue-400" size={24} />
  },
  {
    id: 'enam',
    title: 'National Agriculture Market (e-NAM)',
    provider: 'Central Government',
    category: 'All',
    description: 'Pan-India electronic trading portal which networks the existing APMC mandis to create a unified national market.',
    eligibility: ['Farmers registered with APMC', 'Traders and FPOs'],
    link: 'https://enam.gov.in/web/',
    icon: <Wallet className="text-green-600" size={24} />
  }
];

export function SchemesScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [activeCategory, setActiveCategory] = useState<SchemeCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredSchemes = schemes.filter(scheme => {
    const matchesCategory = activeCategory === 'All' || scheme.category === activeCategory;
    const matchesSearch = scheme.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          scheme.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="flex flex-col min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-24">
      <div className="bg-[#F7FAF3]/95 dark:bg-[#101410]/95 backdrop-blur-md sticky top-0 z-30 border-b border-[#BFC9BD]/70 dark:border-[#404940]">
        <ScreenHeader
          title={t('schemes_title')}
          subtitle="PM-KISAN, loans & subsidies"
          onBack={() => { navigate(-1); }}
          sticky={false}
          className="border-b-0 bg-transparent dark:bg-transparent backdrop-blur-none"
        />

        <div className="px-4 pb-3.5 space-y-3">
          <div className="relative">
            <Search size={18} className="absolute left-3.5 top-3.5 text-[#404940] dark:text-[#BFC9BD] pointer-events-none" />
            <input
              type="text"
              aria-label={t("search_schemes")}
              className="block w-full min-h-[46px] pl-10 pr-4 bg-[#FFFFFF] dark:bg-[#1C211C] border border-[#BFC9BD] dark:border-[#404940] rounded-xl text-sm text-[#181D18] dark:text-[#E0E4DC] placeholder:text-[#404940]/70 dark:placeholder:text-[#BFC9BD]/70 focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223] focus:outline-none"
              placeholder={t("search_schemes")}
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); }}
            />
          </div>

          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {(['All', 'Subsidies', 'Loans', 'Insurance'] as SchemeCategory[]).map(category => (
              <button
                type="button"
                aria-pressed={activeCategory === category}
                key={category}
                onClick={() => { setActiveCategory(category); }}
                className={`min-h-[36px] px-4 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                  activeCategory === category
                    ? 'bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916]'
                    : 'bg-[#FFFFFF] dark:bg-[#1C211C] border border-[#BFC9BD]/80 dark:border-[#404940] text-[#404940] dark:text-[#BFC9BD]'
                }`}
              >
                {category}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1 p-4">
        <AnimatePresence>
          {filteredSchemes.length > 0 ? (
            <div className="space-y-3.5">
              {filteredSchemes.map((scheme, index) => (
                <motion.div
                  key={scheme.id}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ delay: index * 0.04 }}
                  className="bg-[#FFFFFF] dark:bg-[#1C211C] border border-[#BFC9BD]/80 dark:border-[#404940] rounded-2xl p-4"
                >
                  <div className="flex items-start gap-3.5 mb-2.5">
                    <div className="w-11 h-11 bg-[#F1F5ED] dark:bg-[#272B26] rounded-xl flex items-center justify-center shrink-0">
                      {scheme.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] truncate">
                          {scheme.provider}
                        </span>
                        <span className="text-[10px] font-bold bg-[#236B38]/12 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799] px-2 py-0.5 rounded-full shrink-0">
                          {scheme.category}
                        </span>
                      </div>
                      <h3 className="font-display text-lg text-[#181D18] dark:text-[#E0E4DC] mt-0.5 leading-snug">
                        {scheme.title}
                      </h3>
                    </div>
                  </div>

                  <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mb-3 leading-relaxed">
                    {scheme.description}
                  </p>

                  <div className="bg-gray-50 dark:bg-gray-700/30 rounded-xl p-3 mb-4 border border-gray-100 dark:border-gray-700/50">
                    <h4 className="text-xs font-bold text-gray-700 dark:text-gray-300 mb-2 uppercase tracking-wide">{t('eligibility_highlights')}</h4>
                    <ul className="text-xs text-gray-600 dark:text-gray-400 space-y-1">
                      {scheme.eligibility.map((req, i) => (
                        <li key={i} className="flex items-center">
                          <div className="w-1.5 h-1.5 bg-secondary rounded-full mr-2" />
                          {t(req) || req}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <a href={scheme.link} target="_blank" rel="noopener noreferrer" className="w-full py-3 bg-gray-50 dark:bg-gray-700 hover:bg-primary hover:text-white dark:hover:bg-primary text-primary dark:text-primary-light font-bold rounded-xl transition-colors flex items-center justify-center group">
                    <span>{t('check_eligibility')}</span>
                    <ChevronRight size={18} className="ml-1 group-hover:translate-x-1 transition-transform" />
                  </a>
                </motion.div>
              ))}
            </div>
          ) : (
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              className="text-center py-20 text-gray-500 dark:text-gray-400"
            >
              <Landmark size={48} className="mx-auto mb-4 opacity-50" />
              <p className="text-lg font-medium">No schemes found.</p>
              <p className="text-sm">Try adjusting your filters or search.</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
