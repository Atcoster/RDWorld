export interface LandmarkStoryMeta {
  year: string;
  titleEn: string;
  highlightEs: string;
  highlightEn: string;
  storyEs: string;
  storyEn: string;
  accent: "gold" | "teal" | "coral" | "slate";
}

export const LANDMARK_STORIES: Record<string, LandmarkStoryMeta> = {
  zona_colonial: {
    year: "1498",
    titleEn: "Colonial Zone (Calle El Conde)",
    highlightEs: "Patrimonio UNESCO · Centro Histórico",
    highlightEn: "UNESCO Heritage · Historic Core",
    storyEs:
      "Primer asentamiento europeo permanente en América, trazado en cuadrícula renacentista sobre la margen oeste del río Ozama. La Calle El Conde conecta plazas, conventos y comercios históricos desde hace cinco siglos.",
    storyEn:
      "The oldest permanent European settlement in the Americas, laid out on a Renaissance grid along the western bank of the Ozama River. Pedestrian Calle El Conde links historic plazas, convents, and storefronts across five centuries.",
    accent: "gold",
  },
  catedral_primada: {
    year: "1512–1541",
    titleEn: "Primate Cathedral of America",
    highlightEs: "Piedra coralina · 16 m",
    highlightEn: "Coral limestone · 16 m",
    storyEs:
      "Primera catedral consagrada del Nuevo Mundo, edificada en piedra caliza coralina combinando bóvedas góticas y portada plateresca. Su fachada norte domina el Parque Colón.",
    storyEn:
      "The oldest consecrated cathedral in the New World, built from local coral limestone blending Gothic vaults with a Plateresque facade. Its northern portal anchors Parque Colón.",
    accent: "gold",
  },
  parque_colon: {
    year: "1506 / 1887",
    titleEn: "Columbus Park",
    highlightEs: "Plaza mayor · Zona Colonial",
    highlightEn: "Main square · Colonial Zone",
    storyEs:
      "Histórica Plaza Mayor de la ciudad colonial, presidida por la estatua de bronce de Cristóbal Colón desde 1887. Hoy reúne terrazas, artistas locales y paseantes bajo árboles de sombra.",
    storyEn:
      "Historic main square of the colonial city, centered around the 1887 bronze statue of Christopher Columbus. Today it gathers sidewalk cafes, street musicians, and shaded trees.",
    accent: "teal",
  },
  alcazar_de_colon: {
    year: "1510–1514",
    titleEn: "Alcázar de Colón",
    highlightEs: "Palacio virreinal · Plaza España",
    highlightEn: "Viceroyal palace · Plaza España",
    storyEs:
      "Residencia del virrey Diego Colón construida en piedra coralina sin mortero, célebre por sus dobles arcadas abiertas hacia la Plaza de España y el puerto del Ozama.",
    storyEn:
      "Built for Viceroy Diego Columbus in cut coral limestone, famed for its double-arched loggias overlooking Plaza de España and the Ozama harbor.",
    accent: "gold",
  },
  fortaleza_ozama: {
    year: "1502–1508",
    titleEn: "Ozama Fortress (Torre del Homenaje)",
    highlightEs: "Fortaleza más antigua · 18 m",
    highlightEn: "Oldest fortress · 18 m",
    storyEs:
      "Primera fortaleza militar europea en América, levantada para vigilar la entrada del río Ozama. Su Torre del Homenaje de 18 metros ofrece vistas directas al puerto y al casco antiguo.",
    storyEn:
      "The oldest European military fortress in the Americas, built to guard the mouth of the Ozama River. Its 18-meter Torre del Homenaje overlooks both the port and the colonial rooftops.",
    accent: "coral",
  },
  malecon: {
    year: "1936",
    titleEn: "Santo Domingo Malecón (Obelisco Macho)",
    highlightEs: "Frente costero · 40 m",
    highlightEn: "Oceanfront · 40 m",
    storyEs:
      "Paseo marítimo sobre el mar Caribe presidido por el Obelisco Macho de 40 metros en la Avenida George Washington. Brisa marina, palmeras reales y murales acompañan todo el litoral.",
    storyEn:
      "Caribbean seafront boulevard anchored by the 40-meter Obelisco Macho along George Washington Avenue. Ocean spray, royal palms, and coastal murals define the city edge.",
    accent: "teal",
  },
  faro_a_colon: {
    year: "1992",
    titleEn: "Columbus Lighthouse",
    highlightEs: "Monumento cruciforme · 210 m",
    highlightEn: "Cruciform monument · 210 m",
    storyEs:
      "Imponente monumento y mausoleo de hormigón en forma de cruz situado en Santo Domingo Este. Sus muros inclinados y galerías dominan el parque del Mirador del Este.",
    storyEn:
      "Monumental cross-shaped concrete mausoleum and museum in Santo Domingo Este. Its dramatic sloped walls anchor the broad parkland of Mirador del Este.",
    accent: "slate",
  },
  palacio_nacional: {
    year: "1947",
    titleEn: "National Palace",
    highlightEs: "Travertino rosado · 34 m",
    highlightEn: "Pink travertine · 34 m",
    storyEs:
      "Sede del Poder Ejecutivo dominicano diseñada por Guido D'Alessandro en estilo neoclásico con travertino dominicano rosado y una cúpula de 34 metros en el corazón de Gazcue.",
    storyEn:
      "Neoclassical seat of the Dominican Presidency designed by Guido D'Alessandro in local pink travertine, crowned by a 34-meter dome in Gazcue.",
    accent: "coral",
  },
  plaza_de_la_cultura: {
    year: "1973",
    titleEn: "Plaza of Culture Juan Pablo Duarte",
    highlightEs: "Campus cultural · Gazcue",
    highlightEn: "Cultural campus · Gazcue",
    storyEs:
      "Gran complejo arbolado que reúne el Teatro Nacional, la Biblioteca Nacional y los principales museos de arte, historia y antropología del país.",
    storyEn:
      "Expansive tree-lined cultural park uniting the National Theatre, National Library, and the nation's flagship art, history, and anthropology museums.",
    accent: "teal",
  },
  teatro_nacional: {
    year: "1973",
    titleEn: "Eduardo Brito National Theatre",
    highlightEs: "Mármol modernista · 28 m",
    highlightEn: "Modernist marble · 28 m",
    storyEs:
      "Templo de las artes escénicas concebido por Teófilo Carbonell con columnata monumental, escalinata abierta y revestimiento en mármol travertino blanco.",
    storyEn:
      "Modernist performing arts landmark designed by Teófilo Carbonell, distinguished by its colonnade, grand plaza steps, and white travertine facade.",
    accent: "slate",
  },
  estadio_quisqueya: {
    year: "1955",
    titleEn: "Quisqueya Juan Marichal Stadium",
    highlightEs: "Béisbol invernal · LIDOM",
    highlightEn: "Winter baseball · LIDOM",
    storyEs:
      "Catedral del béisbol dominicano en el Ensanche La Fe, sede compartida de los Tigres del Licey y los Leones del Escogido desde mediados del siglo XX.",
    storyEn:
      "Temple of Dominican winter baseball in Ensanche La Fe, home stadium of both Tigres del Licey and Leones del Escogido since 1955.",
    accent: "coral",
  },
  agora_mall: {
    year: "2012",
    titleEn: "Ágora Mall",
    highlightEs: "Atrio acristalado · Piantini",
    highlightEn: "Glass atrium · Piantini",
    storyEs:
      "Centro comercial de arquitectura sostenible en la intersección de John F. Kennedy y Abraham Lincoln, reconocido por su gran techo acristalado de luz natural.",
    storyEn:
      "LEED-certified shopping center at John F. Kennedy and Abraham Lincoln avenues, known for its sunlit glass-vaulted atrium.",
    accent: "teal",
  },
  bluemall: {
    year: "2010",
    titleEn: "BlueMall Santo Domingo",
    highlightEs: "Torre de cristal · 69 m",
    highlightEn: "Glass tower · 69 m",
    storyEs:
      "Icono contemporáneo de muro cortina azul de 23 niveles sobre la Avenida Winston Churchill, referente comercial y hotelero del Polígono Central.",
    storyEn:
      "23-story blue curtain-wall tower on Winston Churchill Avenue, anchoring the modern retail and hotel skyline of Polígono Central.",
    accent: "slate",
  },
  acropolis_center: {
    year: "2002",
    titleEn: "Acrópolis Business Mall",
    highlightEs: "Corredor financiero · 68 m",
    highlightEn: "Financial tower · 68 m",
    storyEs:
      "Torre corporativa escalonada y galería comercial que marcó el despegue vertical del distrito financiero de Piantini sobre la Avenida Winston Churchill.",
    storyEn:
      "Stepped corporate tower and retail galleria that helped define Piantini's vertical business corridor along Winston Churchill Avenue.",
    accent: "slate",
  },
  parque_mirador_sur: {
    year: "1970",
    titleEn: "Mirador Sur Park",
    highlightEs: "6 km · Farallón costero",
    highlightEn: "6 km · Coastal limestone cliff",
    storyEs:
      "Corredor verde de seis kilómetros sobre el farallón calizo que mira al Caribe, punto de encuentro diario para caminar, correr y disfrutar la brisa marina.",
    storyEn:
      "Six-kilometer linear greenway perched along the coastal limestone bluff overlooking the Caribbean, beloved by walkers and runners.",
    accent: "teal",
  },
};
