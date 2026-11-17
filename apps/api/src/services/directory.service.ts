import {
  canSeeContent,
  normalizeSearch,
  type ClubCardDto,
  type ClubDirectoryQuery,
  type ClubPageDto,
  type CurrentUser,
  type HomeDto,
} from '@uniconnect/shared';
import { HttpError } from '../lib/http-error.js';
import type { Deps } from '../types/domain.js';

/** US22 : un club désactivé ou un contenu masqué n'est plus visible que des administrateurs. */
const isAdmin = (viewer: CurrentUser | null) => viewer?.role === 'administrateur' && viewer.status === 'actif';

const FEATURED_CLUBS = 6;
const HOME_EVENTS = 4;

/** US03 : annuaire ; US04 : page d'un club ; US06 : page d'accueil. Ouverts aux visiteurs. */
export class DirectoryService {
  constructor(private readonly deps: Pick<Deps, 'directory' | 'posts' | 'events' | 'members'>) {}

  /** US03 : clubs actifs, filtrés par nom (sans tenir compte des accents) et par catégorie, triés par nom. */
  async listClubs(viewer: CurrentUser | null, query: ClubDirectoryQuery): Promise<ClubCardDto[]> {
    const [clubs, mine] = await Promise.all([
      this.deps.directory.listClubs({ includeInactive: isAdmin(viewer) }),
      viewer ? this.deps.directory.listMembershipsOf(viewer.id) : [],
    ]);
    const statusOf = new Map(mine.map((m) => [m.clubId, m.status]));
    const needle = normalizeSearch(query.q);
    return clubs
      .map((club) => (viewer ? { ...club, membershipStatus: statusOf.get(club.id) ?? null } : club))
      .filter(
      (club) =>
        (!query.category || club.category === query.category) &&
        (!needle || normalizeSearch(club.name).includes(needle)),
    );
  }

  /** US04 : page d'un club par son adresse lisible ; un club désactivé est introuvable sauf pour un administrateur. */
  async getPage(slug: string, viewer: CurrentUser | null): Promise<ClubPageDto> {
    const admin = isAdmin(viewer);
    const club = await this.deps.directory.findClubBySlug(slug);
    if (!club || (!club.isActive && !admin)) throw new HttpError(404, 'Club introuvable', 'NOT_FOUND');

    const [responsables, posts, events, membership] = await Promise.all([
      this.deps.directory.listResponsables(club.id),
      this.deps.posts.listByClub(club.id, { includeHidden: admin }),
      this.deps.events.listByClub(club.id, { includeHidden: admin }),
      viewer ? this.deps.directory.findMembership(club.id, viewer.id) : null,
    ]);

    // US16 : les contenus « membres » ne sont montrés qu'aux membres du club et aux administrateurs.
    const isClubMember =
      !!viewer && (viewer.managedClubIds.includes(club.id) || (await this.deps.members.isMember(club.id, viewer.id)));
    const reader = viewer ? { ...viewer, isClubMember } : null;
    const now = Date.now();

    return {
      club,
      responsables,
      posts: posts.filter((p) => canSeeContent(p.visibility, reader)),
      events: events.filter((e) => Date.parse(e.endsAt) > now && canSeeContent(e.visibility, reader)),
      membership,
    };
  }

  /** US06 : clubs ayant le plus de membres et prochains événements publics. */
  async home(): Promise<HomeDto> {
    const [clubs, agenda] = await Promise.all([
      this.deps.directory.listClubs({ includeInactive: false }),
      this.deps.events.listUpcoming({
        after: new Date().toISOString(),
        page: 1,
        pageSize: HOME_EVENTS,
        includeHidden: false,
        memberClubIds: [],
      }),
    ]);
    const featuredClubs = [...clubs]
      .sort((a, b) => b.memberCount - a.memberCount || a.name.localeCompare(b.name, 'fr'))
      .slice(0, FEATURED_CLUBS);
    return { featuredClubs, upcomingEvents: agenda.events };
  }
}