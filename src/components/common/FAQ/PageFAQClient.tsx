'use client'
import { useTranslation } from '@/hooks/useTranslation'
import Question from './subcomponents/Question'
import TranslatedText from '@/components/common/TranslatedText'
import Button from '@/components/common/Button'
import { DetailedFaqPageData } from '@/actions/detailedFaqActions'

interface PageFAQClientProps {
  initialData: DetailedFaqPageData
  titleKey?: string
  descriptionKey?: string
  className?: string
}

const PageFAQClient = ({
  initialData,
  titleKey = 'common.faq.title',
  descriptionKey = 'common.faq.description',
  className = ''
}: PageFAQClientProps) => {
  const { t, language } = useTranslation()

  // Traduire les items
  const translatedFaqItems = initialData.faqItems.map(item => {
    const lang = language.toLowerCase()
    const question = item.translations?.question?.[lang] || item.question
    const answer = item.translations?.answer?.[lang] || item.answer

    return {
      title: question,
      content: answer,
      order: item.order
    }
  })

  const sortedFaqItems = translatedFaqItems.sort((a, b) => a.order - b.order)

  if (sortedFaqItems.length === 0) {
    return null
  }

  return (
    <section className={`w-full py-16 px-5 sm:px-8 md:py-32 md:px-10 max-w-screen-2xl mx-auto ${className}`}>
      <div className="flex flex-col lg:flex-row gap-10 lg:gap-20">

        {/* Left column — title + CTA */}
        <div className="w-full lg:w-1/3 lg:sticky lg:top-32 self-start [container-type:inline-size]" data-anim="faq-left">
          <span className="section-number">Questions</span>
          <h2 className="serif text-[length:min(2.25rem,15cqw)] sm:text-[length:min(3rem,15cqw)] md:text-[length:min(3.75rem,15cqw)] leading-tight mb-6 md:mb-8 break-words">
            <TranslatedText
              as="span"
              translationKey={titleKey}
              className="italic text-[var(--gold-accent)]"
              allowHtml={true}
            />
          </h2>
          <TranslatedText
            as="p"
            translationKey={descriptionKey}
            className="text-sm text-[var(--gray-text)] leading-relaxed md:leading-loose mb-6 md:mb-8"
            allowHtml={true}
          />
          <Button
            text={t('buttons.viewGlobalFAQ')}
            additionalClassName="bg-gold-accent"
            link="/faq"
          />
        </div>

        {/* Right column — questions */}
        <div className="w-full min-w-0 lg:w-2/3 border-t border-[var(--border-light)]">
          {sortedFaqItems.map((item, index) => (
            <Question
              key={`${item.title}-${index}`}
              question={item.title}
              answer={item.content}
            />
          ))}
        </div>

      </div>
    </section>
  )
}

export default PageFAQClient
