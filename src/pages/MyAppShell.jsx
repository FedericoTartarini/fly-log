import React, { createElement, lazy, Suspense } from "react";
import {
  ActionIcon,
  Affix,
  AppShell,
  Button,
  Center,
  Container,
  Group,
  Loader,
  Modal,
  Text,
  rem,
} from "@mantine/core";
import { Outlet, useLocation, Link, NavLink } from "react-router-dom";
import { useHeadroom, useMediaQuery } from "@mantine/hooks";
import {
  IconAward,
  IconCalendar,
  IconChartBar,
  IconList,
  IconPlus,
  IconWorld,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { PATHS } from "../constants/MyClasses.ts";
import PageSkeleton from "../components/PageSkeleton.jsx";
import ErrorBoundary from "../components/ErrorBoundary.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import AccountMenu from "../components/AccountMenu";
import AppFooter from "../components/AppFooter";
import FlightFilters from "../components/FlightFilters.tsx";
import useFlightStore from "../store.ts";
import { triggerLightHaptic } from "../utils/nativePlatform.ts";
import classes from "./MyAppShell.module.css";

const FlightEntryForm = lazy(() => import("../components/FlightEntryForm.tsx"));

// A 44 px control with 8 px above and below, plus the 1 px border.
const HEADER_HEIGHT = 61;
const TAB_BAR_HEIGHT = 66;

const PAGES = [
  { to: PATHS.STATS, key: "stats", icon: IconChartBar },
  { to: PATHS.FLIGHTS, key: "flights", icon: IconList },
  { to: PATHS.TOUR, key: "tour", icon: IconWorld },
  { to: PATHS.TIMELINE, key: "timeline", icon: IconCalendar },
  { to: PATHS.BADGES, key: "badges", icon: IconAward },
];

// Passport is a view of the Badges page (see BadgesLayout), so on /passport
// the Badges link points there too, which keeps it marked as the current page.
const linkTo = (to, pathname) =>
  to === PATHS.BADGES && pathname === PATHS.PASSPORT ? PATHS.PASSPORT : to;

// Pages whose flights the header's filter button narrows down.
const FILTER_PAGES = [PATHS.STATS, PATHS.ALL_STATS, PATHS.FLIGHTS, PATHS.TOUR];

// App layout: header, bottom tab bar on phones, the add-flight form, and the
// routed page.
function MyAppShell() {
  const { user, loading } = useAuth();
  const location = useLocation();
  const { t } = useTranslation("common");
  const addFlightOpened = useFlightStore((s) => s.addFlightOpened);
  const addFlightTab = useFlightStore((s) => s.addFlightTab);
  // Nothing to filter yet, so a new user gets no filter button. Kept while
  // loading, so it does not flash away and back for everyone else.
  const hasFlights = useFlightStore(
    (s) => s.isLoading || s.allFlights.length > 0,
  );
  const setAddFlightOpened = useFlightStore((s) => s.setAddFlightOpened);

  const pinned = useHeadroom({ fixedAt: 120 });
  // One switch at 860 px: below it the tab bar, from it the page links. The
  // links need about 790 px in Italian, so tablets in portrait and unfolded
  // phones get the tab bar too. Read synchronously, so the first paint
  // already has the right layout.
  const isPhone = useMediaQuery("(max-width: 53.74em)", false, {
    getInitialValueInEffect: false,
  });
  const showTabs = Boolean(user) && isPhone;
  const showFilter =
    Boolean(user) && hasFlights && FILTER_PAGES.includes(location.pathname);

  const openAddFlight = () => {
    void triggerLightHaptic();
    setAddFlightOpened(true);
  };
  const closeAddFlight = () => setAddFlightOpened(false);

  return (
    <AppShell
      header={{
        height: `calc(${rem(HEADER_HEIGHT)} + var(--fl-safe-top))`,
        collapsed: !pinned,
        offset: false,
      }}
      footer={{
        height: `calc(${rem(TAB_BAR_HEIGHT)} + var(--fl-safe-bottom))`,
        collapsed: !showTabs,
      }}
      transitionDuration={220}
      transitionTimingFunction="ease"
    >
      {/* First Tab stop. Hidden until focused, then jumps past the header and tab bar. */}
      <a href="#main-content" className={classes.skipLink}>
        {t("nav.skip_to_content")}
      </a>
      <AppShell.Header zIndex={400} pt="var(--fl-safe-top)">
        <Container size="lg" h="100%" px="md">
          <Group h="100%" gap="sm" wrap="nowrap">
            <Group
              component={Link}
              to={PATHS.HOME}
              gap={8}
              wrap="nowrap"
              c="var(--fl-ink)"
              style={{ textDecoration: "none" }}
            >
              <img src="/airplane-192.png" alt="" width={30} height={30} />
              <Text component="span" fw={600} fz={20}>
                FlyLog
              </Text>
            </Group>

            {user && !isPhone && (
              <Group
                component="nav"
                aria-label={t("nav.main")}
                h="100%"
                gap={0}
                ml="sm"
                wrap="nowrap"
              >
                {PAGES.map(({ to, key }) => (
                  <NavLink
                    key={key}
                    to={linkTo(to, location.pathname)}
                    className={classes.link}
                  >
                    {t(`nav.${key}`)}
                  </NavLink>
                ))}
              </Group>
            )}

            <Group ml="auto" gap={10} wrap="nowrap">
              {showFilter && <FlightFilters isPhone={isPhone} />}
              {user && !isPhone && (
                <Button
                  radius="xl"
                  h={44}
                  leftSection={<IconPlus size={18} aria-hidden />}
                  onClick={openAddFlight}
                >
                  {t("nav.add_flight")}
                </Button>
              )}
              {!loading && !user && location.pathname !== PATHS.LOGIN && (
                <Button
                  variant="default"
                  radius="xl"
                  h={44}
                  component={Link}
                  to={PATHS.LOGIN}
                >
                  {t("nav.login")}
                </Button>
              )}
              {!loading && <AccountMenu isPhone={isPhone} />}
            </Group>
          </Group>
        </Container>
      </AppShell.Header>

      {showTabs && (
        <>
          <AppShell.Footer>
            <nav aria-label={t("nav.main")} className={classes.tabs}>
              {PAGES.map(({ to, key, icon }) => (
                <NavLink
                  key={key}
                  to={linkTo(to, location.pathname)}
                  className={classes.tab}
                  onClick={() => {
                    void triggerLightHaptic();
                  }}
                >
                  {createElement(icon, {
                    size: 24,
                    stroke: 1.8,
                    "aria-hidden": true,
                  })}
                  {t(`nav.${key}`)}
                </NavLink>
              ))}
            </nav>
          </AppShell.Footer>
          <Affix
            position={{
              bottom: `calc(${rem(TAB_BAR_HEIGHT + 18)} + var(--fl-safe-bottom))`,
              right: 16,
            }}
          >
            <ActionIcon
              size={56}
              radius="xl"
              aria-label={t("nav.add_flight")}
              onClick={openAddFlight}
              style={{ boxShadow: "var(--mantine-shadow-lg)" }}
            >
              <IconPlus size={26} stroke={2.2} aria-hidden />
            </ActionIcon>
          </Affix>
        </>
      )}

      <Modal
        opened={addFlightOpened}
        onClose={closeAddFlight}
        title={t("nav.add_flight")}
        size="lg"
        // Full screen on phones: the form is long and needs the whole width.
        fullScreen={isPhone}
        classNames={{
          content: `${classes.formModal} ${classes.formContent}`,
          header: `${classes.formModal} ${isPhone ? classes.formHeaderPhone : ""}`,
          body: classes.formBody,
        }}
      >
        <Suspense
          fallback={
            <Center>
              <Loader />
            </Center>
          }
        >
          {/* No refetch: the Firestore listener picks the new flight up from
              the local write before the server has even acknowledged it. */}
          <FlightEntryForm onSaved={closeAddFlight} initialTab={addFlightTab} />
        </Suspense>
      </Modal>

      <AppShell.Main
        id="main-content"
        tabIndex={-1}
        pt={`calc(${rem(HEADER_HEIGHT)} + var(--fl-safe-top) + var(--mantine-spacing-md))`}
      >
        <Container size="lg" p={0}>
          {/* Route chunks suspend here rather than at the router, so the
              header stays put instead of being torn down and rebuilt while a
              page loads. */}
          <ErrorBoundary resetKey={location.pathname}>
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </Container>
        {/* Inside Main, so the tab bar's bottom padding keeps it visible. */}
        <AppFooter />
      </AppShell.Main>
    </AppShell>
  );
}

export default MyAppShell;
