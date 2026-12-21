import { levelOffersFor, levelOfferPhotos } from './levelOffers';
import { espeleologiaPublicada } from './espeleologia';
import { media } from './media';
import { getActivityMedia } from './activityMedia';

export type EnglishPageId = 'home' | 'canyoning' | 'ferratas' | 'caving' | 'contact';

export const englishPages = {
  home: {
    path: '/en', title: 'Adventure Tours in Malaga & Costa del Sol | Naturaleza Sin Límites',
    heading: 'Outdoor adventures in Malaga and the Costa del Sol',
    description: 'Discover guided canyoning, via ferrata and caving in Malaga and Andalusia. Choose your level and plan your adventure with Naturaleza Sin Límites.',
    intro: 'Go beyond the beach. Explore canyons, climb equipped rock routes and discover the underground world with a guide. Choose an experience that suits your group, then get in touch to discuss dates and availability.',
    image: media.canyoning.src, alt: 'Canyoning with a helmet, harness and rope',
  },
  canyoning: {
    path: '/en/canyoning', title: 'Guided Canyoning in Malaga & Granada | Naturaleza Sin Límites',
    heading: 'Canyoning in Malaga and Granada',
    description: 'Guided canyoning in Malaga and Granada: beginner, intermediate and advanced experiences. Optional jumps, abseiling and small groups. Ask about dates and prices.',
    intro: 'Follow the water through a canyon, slide over rock and abseil with your guide. From your first descent to technical routes, we choose the experience to match your group, the season and water conditions.',
    image: media.canyoning.src, alt: 'A canyoning participant abseiling above water',
  },
  ferratas: {
    path: '/en/via-ferratas', title: 'Guided Via Ferrata in Malaga & Andalusia | Naturaleza Sin Límites',
    heading: 'Via ferrata in Malaga and Andalusia',
    description: 'Discover guided via ferrata in Malaga and Andalusia: beginner K1–K2, intermediate K3–K4 and advanced K5–K6. Find the right level for your group.',
    intro: 'Climb an equipped rock route using metal rungs and a safety cable. Discover vertical scenery with your guide, choosing a level that matches your experience, fitness and comfort with heights.',
    image: media.ferrata.src, alt: 'A participant wearing a helmet and harness on a via ferrata',
  },
  caving: {
    path: '/en/caving', title: 'Guided Caving in Malaga & Andalusia | Naturaleza Sin Límites',
    heading: 'Caving in Malaga and Andalusia',
    description: 'Explore guided caving in Malaga and Andalusia, from first cave visits to vertical progression and exploration. Experiences from €55 per person; availability on request.',
    intro: 'Discover passages, underground chambers and a different side of Andalusia. Start with the basics, learn vertical rope techniques or plan an exploration with an experienced group. The cave, duration and final price are confirmed when your outing is arranged, subject to permissions and conditions.',
    image: media.espeleologiaHero.src, alt: 'An explorer with a headlamp in a limestone cave',
  },
  contact: {
    path: '/en/contact', title: 'Contact & Adventure Enquiries in Malaga | Naturaleza Sin Límites',
    heading: 'Let’s plan your next adventure',
    description: 'Contact Naturaleza Sin Límites about canyoning, via ferrata and caving in Malaga and Andalusia. Tell us your dates, group size and experience.',
    intro: 'Tell me which activity interests you, your preferred dates and how many people are joining. I reply personally and help you choose the right experience. Sending an enquiry does not confirm a booking or take a payment.',
    image: media.caminito.src, alt: 'The limestone gorge at Caminito del Rey in Malaga',
  },
} as const;

export interface EnglishOffer {
  id: string; name: string; grade: string; description: string; features: string[];
  level: number; minAge: number; fitness: string; experience: boolean; price: number | null;
  image: string; alt: string; credit?: { author: string; license: string; source: string };
}

const translations: Record<string, { name: string; grade: string; description: string; features: string[] }> = {
  'barranquismo-iniciacion': { name: 'Beginner canyoning', grade: 'Easy routes', description: 'Your first canyon descent: natural slides, optional jumps and short abseils, with your guide alongside you.', features: ['No previous experience needed', 'Short abseils', 'Optional jumps', 'A first introduction to canyoning'] },
  'barranquismo-intermedio': { name: 'Intermediate canyoning', grade: 'More vertical terrain', description: 'For people who have already tried canyoning: longer abseils, more water and more time in the canyon.', features: ['Longer abseils', 'More time in the water', 'Rope techniques', 'Small groups'] },
  'barranquismo-avanzado': { name: 'Advanced canyoning', grade: 'Technical routes', description: 'Demanding days with large waterfalls and technical challenges, for experienced groups.', features: ['Previous experience required', 'Large abseils', 'Longer outings', 'Tailored planning'] },
  'ferratas-iniciacion': { name: 'Beginner via ferrata', grade: 'K1–K2', description: 'Your first via ferrata: continuous rungs and low exposure, with your guide explaining each step.', features: ['No previous experience needed', 'Low exposure', 'Continuous metal rungs', 'An introduction to vertical terrain'] },
  'ferratas-intermedio': { name: 'Intermediate via ferrata', grade: 'K3–K4', description: 'Sustained vertical sections, bridges and more height for people who have already tried via ferrata.', features: ['Vertical sections', 'Bridges', 'More exposure', 'Small groups'] },
  'ferratas-avanzado': { name: 'Advanced via ferrata', grade: 'K5–K6', description: 'Athletic moves, overhangs and high exposure. Requires arm strength and previous experience.', features: ['Previous experience required', 'High exposure', 'Athletic moves', 'Tailored planning'] },
  iniciacion: { name: 'Beginner caving', grade: 'Beginner', description: 'A first introduction to the underground world: moving through passages, using a headlamp and learning basic progression techniques.', features: ['No previous experience needed', 'Learn the basics from scratch', 'Safety and cave conservation'] },
  'progresion-vertical': { name: 'Vertical caving progression', grade: 'Intermediate', description: 'Underground rope techniques: descending, ascending, changing equipment and passing rebelays with technical guidance.', features: ['Vertical rope techniques', 'Pitches and rebelays', 'Small groups'] },
  exploracion: { name: 'Cave exploration', grade: 'Advanced', description: 'A longer underground outing for experienced groups, with technical independence and teamwork.', features: ['Previous experience required', 'Tailored group itinerary', 'Subject to permissions and conditions'] },
};

const fitnessLabel = (value: string) => ({ 'Básica': 'Basic', 'Media': 'Moderate', 'Alta': 'High' }[value] ?? value);

/** Translate copy, but read every commercial figure from the existing Spanish offer. */
export function englishOffersFor(page: 'canyoning' | 'ferratas' | 'caving'): EnglishOffer[] {
  if (page === 'caving') return espeleologiaPublicada().map((offer, i) => ({
    ...translations[offer.id], id: offer.id, level: i + 1,
    minAge: offer.requisitos.edadMinima, fitness: fitnessLabel(offer.requisitos.condicionFisica),
    experience: offer.requisitos.experienciaPrevia, price: offer.precioDesde || null,
    image: offer.imagen, alt: 'Illustrative caving photograph',
    credit: { author: getActivityMedia(offer.id)?.sourceTitle ?? 'Source', license: getActivityMedia(offer.id)?.license ?? '', source: getActivityMedia(offer.id)?.sourceUrl ?? media.espeleologiaHero.sourceUrl },
  }));
  return levelOffersFor(page === 'canyoning' ? 'barranquismo' : 'ferratas').map((offer) => {
    const photo = levelOfferPhotos[offer.id];
    return {
      ...translations[offer.id], id: offer.id, level: offer.orden, minAge: offer.edadMinima,
      fitness: fitnessLabel(offer.condicionFisica), experience: offer.experienciaPrevia, price: offer.precioDesde,
      image: photo.src, alt: `Illustrative photograph for ${translations[offer.id].name.toLowerCase()}`,
      credit: { author: photo.autor, license: photo.licencia, source: photo.fuente },
    };
  });
}