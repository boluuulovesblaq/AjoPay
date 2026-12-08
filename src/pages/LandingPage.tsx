import { HeroSection } from '../components/landing/HeroSection'
import { ProblemSection, SolutionSection } from '../components/landing/ProblemSolution'
import { FeaturesSection, HowItWorksSection, TrustSection, UseCasesSection } from '../components/landing/FeatureSections'
import { FaqSection, FinalCta } from '../components/landing/CtaFaq'

export default function LandingPage() {
  return (
    <>
      <HeroSection />
      <ProblemSection />
      <SolutionSection />
      <FeaturesSection />
      <HowItWorksSection />
      <UseCasesSection />
      <TrustSection />
      <FinalCta />
      <FaqSection />
    </>
  )
}
