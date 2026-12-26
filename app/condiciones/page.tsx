import type { Metadata } from 'next';
import LegalPage from '../../components/LegalPage';
import { canonicalUrl } from '../../lib/site-url';

export const metadata: Metadata = {
  title: 'Condicions de compra · El Cercle',
  description: 'Condicions generals de venda de les ampolles El Cercle.',
  alternates: { canonical: canonicalUrl('/condiciones') },
};

export default function CondicionesPage() {
  return (
    <LegalPage
      title="Condicions de compra"
      subtitle="Condicions generals que regeixen la venda de les ampolles de l'edició El Cercle."
      updatedAt="6 de novembre de 2026"
      sections={[
        {
          heading: '1. Identificació del venedor',
          paragraphs: [
            'El venedor és DELIFUSION FOOD & DRINK S.L., NIF B16449233, amb domicili a Calle Moriles 8 Casa 25, 29740 Vélez-Málaga (Málaga). Contacte: joancarlesdisseny@hotmail.com · Atenció al client / WhatsApp: 640 543 626 · Bizum (només pagaments): 640 543 624.',
          ],
        },
        {
          heading: '2. Producte',
          paragraphs: [
            '«El Cercle» és una edició limitada i numerada de vi. Cada comanda inclou ampolles numerades correlativament dins de la tirada vigent. Quan s’esgota, s’inicia automàticament una nova tirada de 500 ampolles amb una numeració nova des de 001. A partir de la compra de 6 ampolles o més, el client rebrà per mail el CERTIFICAT OFICIAL DE PROPIETAT en PDF (amb el codi QR de l’experiència de REALITAT AUGMENTADA) i a més, personalitzem la contraetiqueta amb el nom que indiquis.',
            'Les fotografies i descripcions són orientatives. El color, el got i els detalls de l’etiqueta poden variar lleugerament per les característiques artesanals del producte.',
          ],
        },
        {
          heading: '3. Preu i disponibilitat',
          paragraphs: [
            'El preu de cada ampolla és de 7,50 € (IVA inclòs). Les despeses d’enviament depenen del destí i de l’opció de transport triada, i es mostren de forma clara abans de confirmar la compra.',
            'La tirada vigent és de 500 ampolles. Quan s’esgota, s’inicia automàticament una nova tirada de 500 ampolles amb una numeració nova des de 001. Cada ampolla conserva internament el número de lot per garantir-ne la traçabilitat.',
            'El preu i la disponibilitat es mostren a la web abans de finalitzar la compra. En cas d’error manifest en el preu, et contactarem abans de processar la comanda.',
          ],
        },
        {
          heading: '4. Procés de compra',
          paragraphs: [
            'La compra es formalitza en cinc passos: portada i presentació, notes de tast, selecció de les etiquetes i el tipus de vi, dades de contacte i enviament, resum i pagament. Abans de pagar has d’acceptar aquestes condicions i la política de privacitat.',
            'Un cop rebut el pagament, rebràs un correu de confirmació. A partir de la compra de 6 ampolles o més, rebràs per mail el CERTIFICAT OFICIAL DE PROPIETAT en PDF (amb el codi QR de l’experiència de REALITAT AUGMENTADA) i a més, personalitzem la contraetiqueta amb el nom que indiquis. Si has sol·licitat factura amb dades fiscals, també rebràs la factura adjunta.',
          ],
        },
        {
          heading: '5. Formes de pagament',
          paragraphs: [
            'Targeta de crèdit o dèbit, Apple Pay i Google Pay mitjançant Stripe. El càrrec es fa en euros i Stripe aplica els mecanismes de seguretat i autenticació reforçada (3D Secure) quan correspongui.',
            'Bizum: el client fa l’enviament al número 640 543 624 indicant el nom i el codi de comanda al concepte. La comanda queda pendent fins que verifiquem manualment l’arribada de l’import. En confirmar-la, s’assignen les ampolles i s’envia la confirmació per correu. A partir de 6 ampolles o més, s’envia també el certificat oficial de propietat en PDF i es personalitza la contraetiqueta amb el nom indicat. Si no es rep el Bizum en un termini raonable, la comanda es pot cancel·lar.',
          ],
        },
        {
          heading: '6. Enviament i lliurament',
          paragraphs: [
            'Fem enviaments només a la Península. El termini habitual de lliurament és de 3 a 7 dies laborables des de la confirmació del pagament, sense comptar incidències del transportista.',
            'Cal que siguis major d’edat per rebre el lliurament. Si el transportista no pot lliurar la comanda, deixarà un avís per concertar una nova entrega.',
          ],
        },
        {
          heading: '7. Dret de desistiment',
          paragraphs: [
            'Com a consumidor tens dret a desistir de la compra en un termini de 14 dies naturals des de la recepció del producte, sense necessitat de justificar-ho. Pots consultar el procediment i el formulari a la pàgina de desistiment.',
            'El dret de desistiment pot quedar exclòs en els supòsits legalment previstos per a productes precintats que no siguin aptes per ser retornats per raons de protecció de la salut o d’higiene i que hagin estat desprecintats després del lliurament. La mera obertura de l’embalatge exterior no suposa automàticament la pèrdua del dret de desistiment. Tampoc s’aplica quan el producte ha estat confeccionat segons especificacions del consumidor (per exemple, una contraetiqueta personalitzada), d’acord amb l’article 103 del Text Refós de la Llei General per a la Defensa dels Consumidors i Usuaris.',
          ],
        },
        {
          heading: '8. Devolucions i incidències',
          paragraphs: [
            'Si el producte arriba malmès o no coincideix amb el que has demanat, contacta amb nosaltres a joancarlesdisseny@hotmail.com o a l’atenció al client (640 543 626) en un termini de 14 dies, adjuntant fotografies i el número de comanda. Ens farem càrrec de la recollida i et reenviarem el producte o et retornarem l’import.',
            'El termini de 14 dies indicat per comunicar incidències té com a finalitat facilitar una gestió ràpida i eficaç de les reclamacions. Aquest termini no limita ni substitueix els drets legals que assisteixen el consumidor en matèria de desistiment, garantia legal i manca de conformitat, d’acord amb la normativa vigent.',
          ],
        },
        {
          heading: '9. Atenció al client i resolució de conflictes',
          paragraphs: [
            'Per a qualsevol consulta o reclamació pots escriure a joancarlesdisseny@hotmail.com. Atenció al client / WhatsApp: 640 543 626. Bizum (només pagaments): 640 543 624. Et responem en el termini més breu possible i, en tot cas, en el termini legalment establert.',
            'En cas que sorgeixi qualsevol controvèrsia relacionada amb la compra dels nostres productes o serveis, el client es pot posar en contacte amb nosaltres a través dels canals d’atenció indicats en aquesta web.',
            'DELIFUSION FOOD & DRINK S.L. procurarà resoldre qualsevol incidència mitjançant una solució amistosa i de bona fe.',
            'Així mateix, els consumidors poden acudir als organismes públics de consum competents i utilitzar els mecanismes de resolució alternativa de litigis que resultin aplicables d’acord amb la normativa vigent.',
            'Aquestes condicions es regeixen per la legislació espanyola. Com a consumidor pots adreçar-te als jutjats del teu domicili.',
          ],
        },
      ]}
    />
  );
}
