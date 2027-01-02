'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { PageTransition } from '@/components/page-transition';
import { Link } from '@/i18n/navigation';
import { type Achievement, achievements, getUnlockedAchievements } from '@/lib/achievements';

interface AchievementWithUnlocked extends Achievement {
  unlocked: boolean;
}

export default function SecretAchievementsPage() {
  const t = useTranslations('SecretAchievements');
  const [achievementsList, setAchievementsList] = useState<AchievementWithUnlocked[]>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);

    const unlockedAchievements = getUnlockedAchievements();

    setAchievementsList(
      achievements.map((achievement) => ({
        ...achievement,
        unlocked: unlockedAchievements.includes(achievement.id),
      }))
    );
  }, []);

  if (!mounted) {
    return null;
  }

  const unlockedCount = achievementsList.filter((a) => a.unlocked).length;
  const totalCount = achievementsList.length;

  return (
    <PageTransition>
      <div className="container mx-auto px-4 py-12 max-w-2xl">
        <div className="text-center mb-12">
          <h1 className="text-4xl font-bold mb-4">{t('title')}</h1>
          <p className="text-lg text-muted-foreground mb-2">{t('subtitle')}</p>
          <p className="text-sm text-muted-foreground">
            {t('progress', { unlocked: unlockedCount, total: totalCount })}
          </p>
        </div>

        <div className="space-y-4">
          {achievementsList.map((achievement) => (
            <div
              key={achievement.id}
              className={`flex items-center gap-4 p-5 rounded-lg border-2 transition-all ${
                achievement.unlocked
                  ? 'bg-card border-success shadow-md'
                  : 'bg-muted/40 border-border'
              }`}
            >
              <div
                aria-hidden="true"
                className={`text-4xl ${achievement.unlocked ? '' : 'grayscale blur-sm'}`}
              >
                {achievement.unlocked ? achievement.icon : '🔒'}
              </div>

              <div className="flex-1 min-w-0">
                <h2 className="font-bold">
                  {achievement.unlocked ? t(achievement.titleKey) : '???'}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {achievement.unlocked ? t(achievement.descriptionKey) : t('lockedDesc')}
                </p>
              </div>

              {achievement.unlocked && (
                <span className="text-success text-sm font-medium shrink-0" aria-hidden="true">
                  ✓
                </span>
              )}
            </div>
          ))}
        </div>

        <div className="mt-12 text-center">
          <Link href="/" className="text-primary hover:underline text-sm">
            {t('backHome')}
          </Link>
        </div>
      </div>
    </PageTransition>
  );
}
