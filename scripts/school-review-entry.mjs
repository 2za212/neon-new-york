// These isolated checks start at the school instead of replaying the apartment.
export async function enterSchoolReview(play) {
  await play.page.evaluate(() => {
    const url = new URL(location.href);
    url.searchParams.set('play', 'school');
    history.replaceState(null, '', url);
  });
  await play.reload();
}
