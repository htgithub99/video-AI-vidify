// Well-known dates the radar can place without a search. They are leads, not sources: the brief
// always asks for one reliable source (and whether the person is alive) before anything is written.
export type EventKind = "birthday" | "death" | "wedding" | "release" | "milestone";
export type CalendarPool = "screen" | "country" | "music" | "nfl" | "basketball" | "baseball" | "soccer" | "sports";
export type CalendarEvent = {
  name: string; kind: EventKind; date: string; pool?: CalendarPool; weight: 1 | 2 | 3;
  /** Single-subject Pages this belongs to, e.g. a bandmate or duet partner. */
  tags?: readonly string[]; died?: string; source?: string;
};

// name | born | died (or -) | weight | tags
const people: Partial<Record<CalendarPool, string>> = {
  screen: `Denzel Washington|1954-12-28|-|3
Clint Eastwood|1930-05-31|2026-12-22|3
Keanu Reeves|1964-09-02|-|3
Tom Selleck|1945-01-29|-|3
Sam Elliott|1944-08-09|-|3
Kevin Costner|1955-01-18|-|3
Robin Williams|1951-07-21|2014-08-11|3
Patrick Swayze|1952-08-18|2009-09-14|3
Harrison Ford|1942-07-13|-|3
Sandra Bullock|1964-07-26|-|3
Betty White|1922-01-17|2021-12-31|3
Kurt Russell|1951-03-17|-|3
Goldie Hawn|1945-11-21|-|3
Tom Hanks|1956-07-09|-|3
Rita Wilson|1956-10-26|-|2
Michael J. Fox|1961-06-09|-|3
Tracy Pollan|1960-06-22|-|1
Pierce Brosnan|1953-05-16|-|3
Keely Shaye Smith|1963-09-25|-|1
Paul Newman|1925-01-26|2008-09-26|3
Joanne Woodward|1930-02-27|-|2
Kevin Bacon|1958-07-08|-|2
Kyra Sedgwick|1965-08-19|-|1
Matt Damon|1970-10-08|-|2
Ben Affleck|1972-08-15|-|2
Ted Danson|1947-12-29|-|2
Mary Steenburgen|1953-02-08|-|2
Steve Martin|1945-08-14|-|3
Martin Short|1950-03-26|-|2
Morgan Freeman|1937-06-01|-|3
Al Pacino|1940-04-25|-|3
Robert De Niro|1943-08-17|-|3
Jack Nicholson|1937-04-22|-|3
Dustin Hoffman|1937-08-08|-|2
Robert Redford|1936-08-18|2025-09-16|3
Diane Keaton|1946-01-05|2025-10-11|3
Meryl Streep|1949-06-22|-|3
Sally Field|1946-11-06|-|3
Julia Roberts|1967-10-28|-|3
Michelle Pfeiffer|1958-04-29|-|2
Mel Gibson|1956-01-03|-|2
Bruce Willis|1955-03-19|-|3
Sylvester Stallone|1946-07-06|-|3
Arnold Schwarzenegger|1947-07-30|-|3
Bill Murray|1950-09-21|-|2
Dan Aykroyd|1952-07-01|-|2
Eddie Murphy|1961-04-03|-|2
Jamie Lee Curtis|1958-11-22|-|2
Sigourney Weaver|1949-10-08|-|2
Jeff Bridges|1949-12-04|-|3
Tommy Lee Jones|1946-09-15|-|2
Anthony Hopkins|1937-12-31|-|3
Sean Connery|1930-08-25|2020-10-31|3
Burt Reynolds|1936-02-11|2018-09-06|3
John Wayne|1907-05-26|1979-06-11|3
James Stewart|1908-05-20|1997-07-02|3
Audrey Hepburn|1929-05-04|1993-01-20|3
Katharine Hepburn|1907-05-12|2003-06-29|2
Marilyn Monroe|1926-06-01|1962-08-04|3
Elizabeth Taylor|1932-02-27|2011-03-23|3
Cary Grant|1904-01-18|1986-11-29|2
Lucille Ball|1911-08-06|1989-04-26|3
Dick Van Dyke|1925-12-13|-|3
Julie Andrews|1935-10-01|-|3
Jane Fonda|1937-12-21|-|2
Henry Winkler|1945-10-30|-|2
Ron Howard|1954-03-01|-|2
Carol Burnett|1933-04-26|-|3
James Garner|1928-04-07|2014-07-19|2
Tom Cruise|1962-07-03|-|3
Demi Moore|1962-11-11|-|2
Richard Gere|1949-08-31|-|2
Susan Sarandon|1946-10-04|-|2
Danny Glover|1946-07-22|-|2
Samuel L. Jackson|1948-12-21|-|2
Whoopi Goldberg|1955-11-13|-|2
John Travolta|1954-02-18|-|3
Olivia Newton-John|1948-09-26|2022-08-08|3
Billy Crystal|1948-03-14|-|2
Meg Ryan|1961-11-19|-|2
George Clooney|1961-05-06|-|3
Brad Pitt|1963-12-18|-|2
Liam Neeson|1952-06-07|-|2
Sissy Spacek|1949-12-25|-|2
Christopher Reeve|1952-09-25|2004-10-10|3
John Candy|1950-10-31|1994-03-04|3
James Earl Jones|1931-01-17|2024-09-09|3
Sidney Poitier|1927-02-20|2022-01-06|3
Kirk Douglas|1916-12-09|2020-02-05|2
Michael Douglas|1944-09-25|-|2
Maggie Smith|1934-12-28|2024-09-27|3
Mary Tyler Moore|1936-12-29|2017-01-25|3
Jon Voight|1938-12-29|-|1
Patrick Stewart|1940-07-13|2026-10-28|2
Robert Duvall|1931-01-05|2026-02-15|3
Michael Caine|1933-03-14|2026-12-01|2
Lee Majors|1939-04-23|2026-12-12|2
Chuck Norris|1940-03-10|2026-03-19|2
Catherine O'Hara|1954-03-04|2026-01-30|3
Ian McKellen|1939-05-25|-|2`,
  country: `Dolly Parton|1946-01-19|2026-08-25|3|Dolly Parton
Shania Twain|1965-08-28|-|3
Toby Keith|1961-07-08|2024-02-05|3
Alan Jackson|1958-10-17|-|3
Carl Dean|1942-07-20|2025-03-03|2|Dolly Parton
Vince Gill|1957-04-12|-|2
Reba McEntire|1955-03-28|-|3
George Strait|1952-05-18|-|3
Garth Brooks|1962-02-07|-|3
Trisha Yearwood|1964-09-19|-|2
Willie Nelson|1933-04-29|-|3|Dolly Parton
Johnny Cash|1932-02-26|2003-09-12|3
June Carter Cash|1929-06-23|2003-05-15|2
Loretta Lynn|1932-04-14|2022-10-04|3|Dolly Parton
Patsy Cline|1932-09-08|1963-03-05|3
Hank Williams|1923-09-17|1953-01-01|3
Merle Haggard|1937-04-06|2016-04-06|3
George Jones|1931-09-12|2013-04-26|3
Tammy Wynette|1942-05-05|1998-04-06|2|Dolly Parton
Kenny Rogers|1938-08-21|2020-03-20|3|Dolly Parton
Conway Twitty|1933-09-01|1993-06-05|2
Waylon Jennings|1937-06-15|2002-02-13|2
Kris Kristofferson|1936-06-22|2024-09-28|2
Emmylou Harris|1947-04-02|-|2|Dolly Parton
Linda Ronstadt|1946-07-15|-|3|Dolly Parton
Porter Wagoner|1927-08-12|2007-10-28|2|Dolly Parton
Charley Pride|1934-03-18|2020-12-12|2
Glen Campbell|1936-04-22|2017-08-08|3
John Denver|1943-12-31|1997-10-12|3
Barbara Mandrell|1948-12-25|-|2
Randy Travis|1959-05-04|-|3
Tim McGraw|1967-05-01|-|2
Faith Hill|1967-09-21|-|2
Carrie Underwood|1983-03-10|-|2
Luke Bryan|1976-07-17|-|2
Blake Shelton|1976-06-18|-|2
Martina McBride|1966-07-29|-|2
Naomi Judd|1946-01-11|2022-04-30|2`,
  music: `Frankie Valli|1934-05-03|2026-12-20|3
Elvis Presley|1935-01-08|1977-08-16|3
Freddie Mercury|1946-09-05|1991-11-24|3
John Lennon|1940-10-09|1980-12-08|3
Paul McCartney|1942-06-18|-|3
George Harrison|1943-02-25|2001-11-29|3
Ringo Starr|1940-07-07|-|2
David Bowie|1947-01-08|2016-01-10|3
Michael Jackson|1958-08-29|2009-06-25|3
Prince|1958-06-07|2016-04-21|3
Whitney Houston|1963-08-09|2012-02-11|3
Tina Turner|1939-11-26|2023-05-24|3
Stevie Nicks|1948-05-26|-|3
Bruce Springsteen|1949-09-23|-|3
Elton John|1947-03-25|-|3
Billy Joel|1949-05-09|-|3
Mick Jagger|1943-07-26|-|2
Ozzy Osbourne|1948-12-03|2025-07-22|3|Metallica
Eddie Van Halen|1955-01-26|2020-10-06|3
Kurt Cobain|1967-02-20|1994-04-05|3
Karen Carpenter|1950-03-02|1983-02-04|3
Lemmy Kilmister|1945-12-24|2015-12-28|2|Metallica
James Hetfield|1963-08-03|-|3|Metallica
Lars Ulrich|1963-12-26|-|3|Metallica
Kirk Hammett|1962-11-18|-|3|Metallica
Robert Trujillo|1964-10-23|-|3|Metallica
Cliff Burton|1962-02-10|1986-09-27|3|Metallica
Jason Newsted|1963-03-04|-|2|Metallica`,
  nfl: `Patrick Mahomes|1995-09-17|-|3|Kansas City Chiefs
Travis Kelce|1989-10-05|-|3|Kansas City Chiefs
Andy Reid|1958-03-19|-|3|Kansas City Chiefs
Chris Jones|1994-07-03|-|3|Kansas City Chiefs
Derrick Thomas|1967-01-01|2000-02-08|3|Kansas City Chiefs
Tony Gonzalez|1976-02-27|-|2|Kansas City Chiefs
Len Dawson|1935-06-20|2022-08-24|3|Kansas City Chiefs
Jamaal Charles|1986-12-27|-|2|Kansas City Chiefs
Eric Berry|1988-12-29|-|3|Kansas City Chiefs
Tom Brady|1977-08-03|-|3
Peyton Manning|1976-03-24|-|3
Joe Montana|1956-06-11|-|3|Kansas City Chiefs
John Madden|1936-04-10|2021-12-28|3
Dan Marino|1961-09-15|-|2
Emmitt Smith|1969-05-15|-|2
Brett Favre|1969-10-10|-|2`,
  basketball: `Michael Jordan|1963-02-17|-|3
Kobe Bryant|1978-08-23|2020-01-26|3
LeBron James|1984-12-30|-|3
Magic Johnson|1959-08-14|-|3
Larry Bird|1956-12-07|-|3
Shaquille O'Neal|1972-03-06|-|2
Stephen Curry|1988-03-14|-|3`,
  baseball: `Babe Ruth|1895-02-06|1948-08-16|3
Jackie Robinson|1919-01-31|1972-10-24|3
Derek Jeter|1974-06-26|-|3
Shohei Ohtani|1994-07-05|-|3
Hank Aaron|1934-02-05|2021-01-22|3
Ken Griffey Jr.|1969-11-21|-|2
Mickey Mantle|1931-10-20|1995-08-13|3`,
  soccer: `Lionel Messi|1987-06-24|-|3
Cristiano Ronaldo|1985-02-05|-|3
Pelé|1940-10-23|2022-12-29|3
Diego Maradona|1960-10-30|2020-11-25|3
David Beckham|1975-05-02|-|3
Thierry Henry|1977-08-17|-|2`,
  sports: `Serena Williams|1981-09-26|-|3
Roger Federer|1981-08-08|-|3
Tiger Woods|1975-12-30|-|3
Arnold Palmer|1929-09-10|2016-09-25|2
Jack Nicklaus|1940-01-21|-|2
Muhammad Ali|1942-01-17|2016-06-03|3`,
};

const other: CalendarEvent[] = ([
  ["Tom Hanks & Rita Wilson", "wedding", "1988-04-30", "screen", 3],
  ["Michael J. Fox & Tracy Pollan", "wedding", "1988-07-16", "screen", 3],
  ["Pierce Brosnan & Keely Shaye Smith", "wedding", "2001-08-04", "screen", 3],
  ["Paul Newman & Joanne Woodward", "wedding", "1958-01-29", "screen", 3],
  ["Denzel & Pauletta Washington", "wedding", "1983-06-25", "screen", 3],
  ["Kevin Bacon & Kyra Sedgwick", "wedding", "1988-09-04", "screen", 2],
  ["Tom Selleck & Jillie Mack", "wedding", "1987-08-07", "screen", 3],
  ["Ted Danson & Mary Steenburgen", "wedding", "1995-10-07", "screen", 3],
  ["Sam Elliott & Katharine Ross", "wedding", "1984-05-01", "screen", 3],
  ["Michael & Shakira Caine", "wedding", "1973-01-08", "screen", 2],
  ["Ron & Cheryl Howard", "wedding", "1975-06-07", "screen", 2],
  ["Johnny Cash & June Carter Cash", "wedding", "1968-03-01", "country", 3],
  ["Tim McGraw & Faith Hill", "wedding", "1996-10-06", "country", 3],
  ["Garth Brooks & Trisha Yearwood", "wedding", "2005-12-10", "country", 3],
  ["Vince Gill & Amy Grant", "wedding", "2000-03-10", "country", 2],
  ["Dolly Parton & Carl Dean", "wedding", "1966-05-30", "country", 3, ["Dolly Parton"]],
  ...([
    // US cinema or television openings. Tags are the stars whose Pages care every five years.
    ["It's a Wonderful Life", "1946-12-20", 3, "James Stewart;Donna Reed"], ["The Godfather", "1972-03-24", 3, "Al Pacino;Marlon Brando;Robert Duvall;Diane Keaton"],
    ["Jaws", "1975-06-20", 3, "Richard Dreyfuss"], ["Rocky", "1976-11-21", 3, "Sylvester Stallone"], ["Star Wars", "1977-05-25", 3, "Harrison Ford;Mark Hamill;Carrie Fisher"],
    ["Grease", "1978-06-16", 3, "John Travolta;Olivia Newton-John"], ["Raiders of the Lost Ark", "1981-06-12", 3, "Harrison Ford"], ["E.T. the Extra-Terrestrial", "1982-06-11", 3, "Drew Barrymore"],
    ["Ghostbusters", "1984-06-08", 2, "Bill Murray;Dan Aykroyd"], ["The Breakfast Club", "1985-02-15", 2, "Molly Ringwald"], ["Back to the Future", "1985-07-03", 3, "Michael J. Fox;Christopher Lloyd"],
    ["Top Gun", "1986-05-16", 3, "Tom Cruise;Val Kilmer"], ["Ferris Bueller's Day Off", "1986-06-11", 2, "Matthew Broderick"], ["Dirty Dancing", "1987-08-21", 3, "Patrick Swayze;Jennifer Grey"],
    ["Field of Dreams", "1989-04-21", 2, "Kevin Costner"], ["Pretty Woman", "1990-03-23", 3, "Julia Roberts;Richard Gere"], ["Ghost", "1990-07-13", 3, "Patrick Swayze;Demi Moore;Whoopi Goldberg"],
    ["Home Alone", "1990-11-16", 3, "Macaulay Culkin;Catherine O'Hara;Joe Pesci"], ["A League of Their Own", "1992-07-01", 2, "Tom Hanks;Geena Davis"], ["The Bodyguard", "1992-11-25", 2, "Kevin Costner;Whitney Houston"],
    ["Jurassic Park", "1993-06-11", 2, "Jeff Goldblum;Sam Neill"], ["Sleepless in Seattle", "1993-06-25", 2, "Tom Hanks;Meg Ryan"], ["Mrs. Doubtfire", "1993-11-24", 3, "Robin Williams;Sally Field"],
    ["Tombstone", "1993-12-25", 2, "Kurt Russell;Val Kilmer;Sam Elliott"], ["Forrest Gump", "1994-07-06", 3, "Tom Hanks;Sally Field;Robin Wright"], ["The Shawshank Redemption", "1994-09-23", 2, "Morgan Freeman;Tim Robbins"],
    ["Apollo 13", "1995-06-30", 2, "Tom Hanks;Kevin Bacon"], ["Titanic", "1997-12-19", 3, "Leonardo DiCaprio;Kate Winslet"], ["The Notebook", "2004-06-25", 2, "James Garner;Gena Rowlands"],
    ["Cheers", "1982-09-30", 2, "Ted Danson"], ["The Golden Girls", "1985-09-14", 3, "Betty White;Bea Arthur;Rue McClanahan;Estelle Getty"], ["Friends", "1994-09-22", 2, "Jennifer Aniston;Matthew Perry"],
  ] as [string, string, 1 | 2 | 3, string][]).map(([title, date, weight, stars]) => [title, "release", date, "screen", weight, stars.split(";")] as [string, EventKind, string, CalendarPool, 1 | 2 | 3, string[]]),
  ["At Folsom Prison", "release", "1968-05-06", "country", 3, ["Johnny Cash"]],
  ["No Fences", "release", "1990-08-27", "country", 2, ["Garth Brooks"]],
  ["Come On Over", "release", "1997-11-04", "country", 2, ["Shania Twain"]],
  ["Abbey Road", "release", "1969-09-26", "music", 3, ["The Beatles"]],
  ["The Dark Side of the Moon", "release", "1973-03-01", "music", 2, ["Pink Floyd"]],
  ["Rumours", "release", "1977-02-04", "music", 3, ["Fleetwood Mac"]],
  ["Back in Black", "release", "1980-07-25", "music", 2, ["AC/DC"]],
  ["Born in the U.S.A.", "release", "1984-06-04", "music", 3, ["Bruce Springsteen"]],
  ["Purple Rain", "release", "1984-06-25", "music", 2, ["Prince"]],
  ["The Joshua Tree", "release", "1987-03-09", "music", 2, ["U2"]],
  ["Dolly Parton opens Dollywood", "milestone", "1986-05-03", "country", 2, ["Dolly Parton"]],
  ["Metallica release Kill 'Em All", "release", "1983-07-25", "music", 2, ["Metallica"]],
  ["Metallica release Ride the Lightning", "release", "1984-07-27", "music", 2, ["Metallica"]],
  ["Metallica release Master of Puppets", "release", "1986-03-03", "music", 3, ["Metallica"]],
  ["Metallica release the Black Album", "release", "1991-08-12", "music", 3, ["Metallica"]],
  ["Chiefs win Super Bowl IV", "milestone", "1970-01-11", "nfl", 3, ["Kansas City Chiefs"]],
  ["Chiefs win Super Bowl LIV", "milestone", "2020-02-02", "nfl", 3, ["Kansas City Chiefs"]],
  ["Chiefs win Super Bowl LVII", "milestone", "2023-02-12", "nfl", 3, ["Kansas City Chiefs"]],
  ["Chiefs win Super Bowl LVIII", "milestone", "2024-02-11", "nfl", 3, ["Kansas City Chiefs"]],
] as [string, EventKind, string, CalendarPool, 1 | 2 | 3, string[]?][]).map(([name, kind, date, pool, weight, tags]) => ({ name, kind, date, pool, weight, tags }));

export const eventCalendar: readonly CalendarEvent[] = [
  ...(Object.entries(people) as [CalendarPool, string][]).flatMap(([pool, rows]) => rows.split("\n").flatMap((row): CalendarEvent[] => {
    const [name, born, died, weight, tags] = row.split("|");
    const base = { name, pool, weight: Number(weight) as 1 | 2 | 3, tags: tags?.split(";"), ...(died !== "-" ? { died } : {}) };
    return [{ ...base, kind: "birthday", date: born }, ...(died !== "-" ? [{ ...base, kind: "death" as const, date: died }] : [])];
  })),
  ...other,
];
