import { useState, useEffect } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';

interface Comic {
  id: number;
  series: {
    name: string;
    year_began: number;
  };
  number: string;
  issue: string;
  image: string | null;
}

interface SavedComic {
  id: number;
  comic_id: number;
  title: string;
  issue_number: string;
  cover_url: string | null;
  is_read: boolean;
}

const featuredTitles = [
  { name: 'Watchmen', year: 1986, number: '1' },
  { name: 'Batman', year: 1940, number: '1' },
  { name: 'Nightcrawler', year: 1985, number: '1' },
  { name: 'Daredevil', year: 1964, number: '1' },
  { name: 'Captain America', year: 1968, number: '100' },
  { name: 'Invincible', year: 2003, number: '1' }
];

function ComicCover({ image, title }: {
  image: string | null;
  title: string;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="cover-container">
      {image && !failed ? (
        <img
          src={image}
          alt={title}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <span>No Cover Available</span>
      )}
    </div>
  );
}

function ComicCard({ comic, alreadySaved, saving, onAdd }: {
  comic: Comic;
  alreadySaved: boolean;
  saving: boolean;
  onAdd: () => void;
}) {
  return (
    <div className="comic-card">
      <ComicCover image={comic.image} title={comic.issue} />

      <div className="comic-details">
        <h5>{comic.series.name}</h5>
        <p>Issue #{comic.number} · {comic.series.year_began}</p>

        <button
          className={`btn w-100 mt-auto ${
            alreadySaved ? 'btn-secondary' : 'btn-vault'
          }`}
          disabled={alreadySaved || saving}
          onClick={onAdd}
        >
          {alreadySaved ? 'In Collection' : '+ Add to Collection'}
        </button>
      </div>
    </div>
  );
}

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<Comic[]>([]);
  const [featured, setFeatured] = useState<Comic[]>([]);
  const [collection, setCollection] = useState<SavedComic[]>([]);

  const [loading, setLoading] = useState(false);
  const [featuredLoading, setFeaturedLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [collectionError, setCollectionError] = useState('');

  const [hasSearched, setHasSearched] = useState(false);
  const [activeTab, setActiveTab] = useState('search');
  const [issueFilter, setIssueFilter] = useState('');
  const [collectionSearch, setCollectionSearch] = useState('');
  const [readFilter, setReadFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState('recent');

  const userId = user?.id;

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
    });

    const { data } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUser(session?.user ?? null);
      }
    );

    return () => data.subscription.unsubscribe();
  }, []);

  // Load the signed-in user's saved collection.
  useEffect(() => {
    let active = true;

    async function loadCollection() {
      setCollectionError('');

      if (!userId) {
        setCollection([]);
        return;
      }

      const { data, error } = await supabase
        .from('collection')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (!active) return;

      if (error) {
        setCollectionError(error.message);
      } else {
        setCollection(data ?? []);
      }
    }

    loadCollection();

    return () => {
      active = false;
    };
  }, [userId]);

  // Match featured comics by series, year and issue number.
  useEffect(() => {
    if (!userId) {
      setFeatured([]);
      setFeaturedLoading(false);
      return;
    }

    let active = true;

    async function loadFeatured() {
      setFeaturedLoading(true);
      const comics: Comic[] = [];

      try {
        for (const title of featuredTitles) {
          if (!active) return;

          try {
            const { data, error } = await supabase.functions.invoke(
              'search-comics',
              { body: { search: title.name } }
            );

            if (error) throw error;

            const foundComics: Comic[] = data.results ?? [];

            const match = foundComics.find((comic) =>
              comic.series.name.toLowerCase() === title.name.toLowerCase() &&
              Number(comic.series.year_began) === title.year &&
              String(comic.number) === title.number
            );

            if (match) {
              comics.push(match);
              if (active) setFeatured([...comics]);
            }
          } catch (error) {
            console.error('Unable to load featured comic:', title.name, error);
          }
        }
      } finally {
        if (active) setFeaturedLoading(false);
      }
    }

    setFeatured([]);
    loadFeatured();

    return () => {
      active = false;
    };
  }, [userId]);

  async function signIn() {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'github',
      options: {
        redirectTo: window.location.origin + window.location.pathname
      }
    });

    if (error) alert(error.message);
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      alert(error.message);
      return;
    }

    clearSearch();
    setFeatured([]);
    setCollection([]);
    setCollectionError('');
    setActiveTab('search');
    setCollectionSearch('');
    setReadFilter('all');
    setSortOrder('recent');
  }

  async function searchComics() {
    if (!search.trim() || !user || loading) return;

    setLoading(true);
    setSearchError('');
    setResults([]);
    setHasSearched(true);
    setIssueFilter('');

    try {
      const { data, error } = await supabase.functions.invoke(
        'search-comics',
        { body: { search: search.trim() } }
      );

      if (error) throw error;

      const comics: Comic[] = data.results ?? [];
      const query = search.trim().toLowerCase();

      // Display exact series matches before related titles.
      comics.sort((a, b) => {
        const aExact = a.series.name.toLowerCase() === query ? 0 : 1;
        const bExact = b.series.name.toLowerCase() === query ? 0 : 1;

        return (
          aExact - bExact ||
          a.series.name.localeCompare(b.series.name) ||
          a.series.year_began - b.series.year_began ||
          String(a.number).localeCompare(
            String(b.number), undefined, { numeric: true }
          )
        );
      });

      setResults(comics);
    } catch (error) {
      setSearchError('Unable to search comics. Please try again.');
      console.error(error);
    } finally {
      setLoading(false);
    }
  }

  function clearSearch() {
    setSearch('');
    setResults([]);
    setSearchError('');
    setHasSearched(false);
    setIssueFilter('');
  }

  async function addComic(comic: Comic) {
    if (!user || saving) return;

    setSaving(true);
    setCollectionError('');

    try {
      const { data, error } = await supabase
        .from('collection')
        .insert({
          user_id: user.id,
          comic_id: comic.id,
          title: comic.issue,
          issue_number: comic.number,
          cover_url: comic.image,
          is_read: false
        })
        .select()
        .single();

      if (error) throw error;

      setCollection(previous => [data, ...previous]);
    } catch (error) {
      setCollectionError('Unable to save comic.');
      console.error(error);
    } finally {
      setSaving(false);
    }
  }

  async function removeComic(id: number) {
    if (!user || saving) return;
    if (!window.confirm('Remove this comic from your collection?')) return;

    setSaving(true);
    setCollectionError('');

    try {
      const { error } = await supabase
        .from('collection')
        .delete()
        .eq('id', id)
        .eq('user_id', user.id);

      if (error) throw error;

      setCollection(previous =>
        previous.filter(comic => comic.id !== id)
      );
    } catch (error) {
      setCollectionError('Unable to remove comic.');
      console.error(error);
    } finally {
      setSaving(false);
    }
  }

  async function toggleRead(comic: SavedComic) {
    if (!user || saving) return;

    setSaving(true);
    setCollectionError('');

    try {
      const { data, error } = await supabase
        .from('collection')
        .update({ is_read: !comic.is_read })
        .eq('id', comic.id)
        .eq('user_id', user.id)
        .select()
        .single();

      if (error) throw error;

      setCollection(previous =>
        previous.map(saved => saved.id === comic.id ? data : saved)
      );
    } catch (error) {
      setCollectionError('Unable to update reading status.');
      console.error(error);
    } finally {
      setSaving(false);
    }
  }

  const readCount = collection.filter(comic => comic.is_read).length;
  const unreadCount = collection.length - readCount;

  const filteredResults = results.filter(comic =>
    !issueFilter.trim() ||
    String(comic.number).toLowerCase() === issueFilter.trim().toLowerCase()
  );

  const filteredCollection = collection.filter(comic => {
    const matchesSearch = comic.title.toLowerCase()
      .includes(collectionSearch.trim().toLowerCase());

    const matchesStatus =
      readFilter === 'all' ||
      (readFilter === 'read' && comic.is_read) ||
      (readFilter === 'unread' && !comic.is_read);

    return matchesSearch && matchesStatus;
  });

  if (sortOrder === 'alphabetical') {
    filteredCollection.sort((a, b) =>
      a.title.localeCompare(b.title, undefined, { numeric: true })
    );
  } else if (sortOrder === 'reverse') {
    filteredCollection.sort((a, b) =>
      b.title.localeCompare(a.title, undefined, { numeric: true })
    );
  }

  function renderComics(comics: Comic[], isFeatured = false) {
    return (
      <div className="row g-4">
        {comics.map(comic => (
          <div
            className={isFeatured ? 'col-6 col-md-4' : 'col-6 col-md-4 col-lg-3'}
            key={comic.id}
          >
            <ComicCard
              comic={comic}
              alreadySaved={collection.some(saved => saved.comic_id === comic.id)}
              saving={saving || !user}
              onAdd={() => addComic(comic)}
            />
          </div>
        ))}
      </div>
    );
  }

  return (
    <>
      <nav className="vault-navbar">
        <div className="container d-flex align-items-center justify-content-between flex-wrap gap-3">
          <span className="vault-logo">
            COMIC<span>VAULT</span>
          </span>

          {user ? (
            <div className="d-flex align-items-center gap-3">
              <span className="username">
                {user.user_metadata.user_name || user.email}
              </span>
              <button
                className="btn btn-outline-light btn-sm"
                onClick={signOut}
                disabled={loading || saving}
              >
                Sign Out
              </button>
            </div>
          ) : (
            <button className="btn btn-outline-light" onClick={signIn}>
              Sign in with GitHub
            </button>
          )}
        </div>
      </nav>

      <main className="container">
        <section className="hero-section">
          <div>
            <p className="eyebrow">YOUR PERSONAL COMIC LIBRARY</p>
            <h1>Discover. Collect. Repeat.</h1>
            <p className="hero-description">
              Explore comic books and build your own digital collection.
            </p>
          </div>

          <div className="collection-counter">
            <strong>{collection.length}</strong>
            <span>Comics Collected</span>
          </div>
        </section>

        <div className="vault-tabs">
          <button
            className={`vault-tab ${activeTab === 'search' ? 'active' : ''}`}
            onClick={() => setActiveTab('search')}
          >
            Discover Comics
          </button>

          <button
            className={`vault-tab ${activeTab === 'collection' ? 'active' : ''}`}
            onClick={() => setActiveTab('collection')}
          >
            My Collection ({collection.length})
          </button>
        </div>

        {collectionError && (
          <div className="alert alert-danger">{collectionError}</div>
        )}

        {activeTab === 'search' && (
          <section>
            <form
              className="input-group search-bar"
              onSubmit={e => {
                e.preventDefault();
                searchComics();
              }}
            >
              <input
                className="form-control"
                type="text"
                placeholder="Search Batman, Watchmen, Daredevil..."
                value={search}
                maxLength={100}
                disabled={loading}
                onChange={e => {
                  setSearch(e.target.value);
                  if (!e.target.value.trim()) clearSearch();
                }}
              />

              <button
                className="btn btn-vault"
                type="submit"
                disabled={loading || !user || !search.trim()}
              >
                {loading ? 'Searching...' : 'Search'}
              </button>

              {hasSearched && (
                <button
                  className="btn btn-outline-light"
                  type="button"
                  disabled={loading}
                  onClick={clearSearch}
                >
                  Clear
                </button>
              )}
            </form>

            {!user && (
              <div className="empty-state">
                <h3>Welcome to ComicVault</h3>
                <p>Sign in with GitHub to discover comics and start your collection.</p>
                <button className="btn btn-vault" onClick={signIn}>
                  Get Started
                </button>
              </div>
            )}

            {user && !hasSearched && (
              <>
                <div className="results-heading">
                  <h2>Featured Comics</h2>
                  <span>Explore iconic comic books</span>
                </div>

                {featuredLoading && (
                  <div className="d-flex align-items-center gap-3 mb-4">
                    <div className="spinner-border spinner-border-sm text-danger" />
                    <span className="featured-message">
                      Loading featured comics...
                    </span>
                  </div>
                )}

                {!featuredLoading && featured.length === 0 && (
                  <div className="empty-state">
                    <h3>Find your next comic</h3>
                    <p>Search for your favorite comic book series to get started.</p>
                  </div>
                )}

                {renderComics(featured, true)}
              </>
            )}

            {searchError && (
              <div className="alert alert-danger">{searchError}</div>
            )}

            {loading && (
              <div className="empty-state">
                <div className="spinner-border text-danger" />
                <p className="mt-3">Searching comics...</p>
              </div>
            )}

            {hasSearched && !loading && !searchError && (
              <>
                <div className="results-heading">
                  <h2>Search Results</h2>
                  <span>{filteredResults.length} of {results.length} comics</span>
                </div>

                {results.length > 0 && (
                  <div className="filter-bar">
                    <div>
                      <label htmlFor="issueFilter">Issue Number</label>
                      <input
                        id="issueFilter"
                        className="form-control vault-input"
                        placeholder="All issues"
                        value={issueFilter}
                        onChange={e => setIssueFilter(e.target.value)}
                      />
                    </div>

                    <button
                      className="btn btn-outline-light"
                      onClick={() => setIssueFilter('')}
                    >
                      Clear Filter
                    </button>
                  </div>
                )}

                {filteredResults.length === 0 && (
                  <div className="empty-state">
                    <h3>No comics found</h3>
                    <p>Try a different title or issue number.</p>
                  </div>
                )}

                {renderComics(filteredResults)}
              </>
            )}
          </section>
        )}

        {activeTab === 'collection' && (
          <section>
            <div className="results-heading">
              <h2>My Collection</h2>
              <span>{collection.length} saved comics</span>
            </div>

            {!user && (
              <div className="empty-state">
                <h3>Sign in to view your collection</h3>
                <button className="btn btn-vault" onClick={signIn}>
                  Sign in with GitHub
                </button>
              </div>
            )}

            {user && (
              <>
                <div className="collection-stats">
                  <div className="stat-card">
                    <strong>{collection.length}</strong>
                    <span>Total Comics</span>
                  </div>

                  <div className="stat-card">
                    <strong className="text-success">{readCount}</strong>
                    <span>Read</span>
                  </div>

                  <div className="stat-card">
                    <strong className="text-warning">{unreadCount}</strong>
                    <span>Unread</span>
                  </div>
                </div>

                {collection.length > 0 && (
                  <div className="collection-filters">
                    <div>
                      <label htmlFor="collectionSearch">Search Collection</label>
                      <input
                        id="collectionSearch"
                        className="form-control vault-input"
                        placeholder="Search your comics..."
                        value={collectionSearch}
                        onChange={e => setCollectionSearch(e.target.value)}
                      />
                    </div>

                    <div>
                      <label htmlFor="readFilter">Reading Status</label>
                      <select
                        id="readFilter"
                        className="form-select vault-input"
                        value={readFilter}
                        onChange={e => setReadFilter(e.target.value)}
                      >
                        <option value="all">All Comics</option>
                        <option value="read">Read</option>
                        <option value="unread">Unread</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor="sortOrder">Sort By</label>
                      <select
                        id="sortOrder"
                        className="form-select vault-input"
                        value={sortOrder}
                        onChange={e => setSortOrder(e.target.value)}
                      >
                        <option value="recent">Recently Added</option>
                        <option value="alphabetical">Title (A-Z)</option>
                        <option value="reverse">Title (Z-A)</option>
                      </select>
                    </div>
                  </div>
                )}

                {collection.length === 0 && (
                  <div className="empty-state">
                    <h3>Your collection is empty</h3>
                    <p>Discover comics and add them to your vault.</p>
                    <button
                      className="btn btn-vault"
                      onClick={() => setActiveTab('search')}
                    >
                      Discover Comics
                    </button>
                  </div>
                )}

                {collection.length > 0 && filteredCollection.length === 0 && (
                  <div className="empty-state">
                    <h3>No matching comics</h3>
                    <p>Try changing your filters.</p>
                  </div>
                )}

                <div className="row g-4">
                  {filteredCollection.map(comic => (
                    <div className="col-6 col-md-4 col-lg-3" key={comic.id}>
                      <div className="comic-card">
                        <ComicCover image={comic.cover_url} title={comic.title} />

                        <div className="comic-details">
                          <h5>{comic.title}</h5>

                          <span className={`reading-status ${
                            comic.is_read ? 'status-read' : 'status-unread'
                          }`}>
                            {comic.is_read ? 'Read' : 'Unread'}
                          </span>

                          <div className="mt-auto">
                            <button
                              className={`btn w-100 mb-2 ${
                                comic.is_read
                                  ? 'btn-outline-secondary'
                                  : 'btn-outline-success'
                              }`}
                              disabled={saving}
                              onClick={() => toggleRead(comic)}
                            >
                              {comic.is_read ? 'Mark as Unread' : 'Mark as Read'}
                            </button>

                            <button
                              className="btn btn-outline-danger w-100"
                              disabled={saving}
                              onClick={() => removeComic(comic.id)}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        )}

        <footer className="vault-footer">
          <p>ComicVault · Comic Collection Tracker</p>
          <p>
            Comic data provided by{' '}
            <a href="https://metron.cloud/" target="_blank" rel="noreferrer">
              Metron
            </a>
          </p>
        </footer>
      </main>
    </>
  );
}

export default App;