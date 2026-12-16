import React, { useState } from "react";
import {
  ActionIcon,
  Alert,
  Anchor,
  Button,
  Drawer,
  Group,
  Modal,
  PasswordInput,
  Popover,
  Stack,
  Text,
} from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import { IconUser } from "@tabler/icons-react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext.jsx";
import { PATHS } from "../constants/MyClasses.ts";
import AppearanceControl from "./AppearanceControl";
import LanguageSwitcher from "./LanguageSwitcher";

// "Federico Tartarini" -> "FT". Falls back to the first letter of the email.
const initials = (user) => {
  const words = (user.displayName ?? "").trim().split(/\s+/).filter(Boolean);
  const letters = words.length
    ? words[0][0] + (words.length > 1 ? words.at(-1)[0] : "")
    : (user.email ?? "?")[0];
  return letters.toUpperCase();
};

// Account button with name, email, Appearance, Language, About, Privacy,
// Sign out and Delete account. A bottom sheet on phones and a dropdown on
// wider screens. Signed-out visitors get the same button, so they can still
// change language and theme.
function AccountMenu({ isPhone }) {
  const [opened, { toggle, close }] = useDisclosure(false);
  const [deleteOpened, { open: openDelete, close: closeDelete }] =
    useDisclosure(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const { user, signOut, deleteAccount } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const needsPassword = Boolean(
    user?.providerData?.some((provider) => provider?.providerId === "password"),
  );

  const handleSignOut = async () => {
    close();
    await signOut();
    navigate(PATHS.HOME);
  };

  const handleOpenDelete = () => {
    close();
    setDeletePassword("");
    setDeleteError(null);
    openDelete();
  };

  const handleCloseDelete = () => {
    if (deleting) return;
    setDeletePassword("");
    setDeleteError(null);
    closeDelete();
  };

  const handleConfirmDelete = async (event) => {
    event.preventDefault();
    if (needsPassword && !deletePassword) {
      setDeleteError(t("account.delete_password_required"));
      return;
    }

    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteAccount(needsPassword ? deletePassword : undefined);
      setDeletePassword("");
      closeDelete();
      notifications.show({
        message: t("account.delete_success"),
        color: "green",
      });
      navigate(PATHS.HOME);
    } catch (error) {
      const code = error?.code ?? "";
      const raw = String(error?.message ?? "");
      if (
        code === "auth/requires-recent-login" ||
        raw.includes("auth/requires-recent-login")
      ) {
        setDeleteError(t("account.delete_reauth_required"));
      } else if (
        code === "auth/wrong-password" ||
        code === "auth/invalid-credential" ||
        raw.includes("auth/wrong-password") ||
        raw.includes("auth/invalid-credential")
      ) {
        setDeleteError(t("account.delete_wrong_password"));
      } else {
        setDeleteError(t("account.delete_failed"));
      }
    } finally {
      setDeleting(false);
    }
  };

  const title = user
    ? user.displayName || t("account.title")
    : t("account.settings");

  const body = (
    <Stack gap="lg" data-cy="account-panel">
      <AppearanceControl />
      <LanguageSwitcher />
      <Stack gap={4}>
        <Anchor
          component={Link}
          to={PATHS.ABOUT}
          onClick={close}
          c="var(--fl-ink)"
          fw={500}
          mih={44}
          display="flex"
          style={{ alignItems: "center" }}
        >
          {t("account.about")}
        </Anchor>
        <Anchor
          component={Link}
          to={PATHS.PRIVACY}
          onClick={close}
          c="var(--fl-ink)"
          fw={500}
          mih={44}
          display="flex"
          style={{ alignItems: "center" }}
        >
          {t("account.privacy")}
        </Anchor>
        {user && (
          <>
            <Button
              variant="default"
              radius="xl"
              size="md"
              h={48}
              onClick={handleSignOut}
            >
              {t("nav.sign_out")}
            </Button>
            <Button
              variant="subtle"
              color="red"
              radius="xl"
              size="sm"
              mt={4}
              h={44}
              onClick={handleOpenDelete}
              data-cy="account-delete-trigger"
            >
              {t("account.delete_account")}
            </Button>
          </>
        )}
      </Stack>
    </Stack>
  );

  const deleteModal = (
    <Modal
      opened={deleteOpened}
      onClose={handleCloseDelete}
      title={t("account.delete_title")}
      centered
      zIndex={600}
    >
      <form onSubmit={handleConfirmDelete}>
        <Stack gap="md">
          <Text size="sm">{t("account.delete_warning")}</Text>
          {needsPassword && (
            <PasswordInput
              label={t("account.delete_password_label")}
              placeholder={t("account.delete_password_placeholder")}
              value={deletePassword}
              onChange={(event) => setDeletePassword(event.currentTarget.value)}
              autoComplete="current-password"
              required
              withAsterisk={false}
              data-cy="account-delete-password"
            />
          )}
          {deleteError && (
            <Alert color="red" role="alert" data-cy="account-delete-error">
              {deleteError}
            </Alert>
          )}
          <Group justify="flex-end" gap="sm" mt="xs">
            <Button
              variant="default"
              radius="xl"
              onClick={handleCloseDelete}
              disabled={deleting}
            >
              {t("account.delete_cancel")}
            </Button>
            <Button
              type="submit"
              color="red"
              radius="xl"
              loading={deleting}
              data-cy="account-delete-confirm"
            >
              {t("account.delete_confirm")}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );

  const trigger = (
    <ActionIcon
      variant="default"
      bg="var(--fl-subtle)"
      size={44}
      radius="xl"
      aria-label={t("account.menu")}
      data-cy="account-menu"
      onClick={toggle}
      {...(isPhone && { "aria-expanded": opened })}
    >
      {user ? (
        <Text fw={600} size="sm">
          {initials(user)}
        </Text>
      ) : (
        <IconUser size={20} aria-hidden />
      )}
    </ActionIcon>
  );

  if (isPhone) {
    return (
      <>
        {trigger}
        <Drawer
          opened={opened}
          onClose={close}
          position="bottom"
          size="auto"
          // Above the header (400), which a default drawer opens under.
          zIndex={500}
          title={
            <>
              {title}
              {user && (
                <Text component="span" display="block" size="sm" c="dimmed">
                  {user.email}
                </Text>
              )}
            </>
          }
          styles={{
            content: {
              borderRadius: "20px 20px 0 0",
              height: "auto",
              maxHeight: "calc(100dvh - var(--fl-safe-top) - 16px)",
            },
            body: {
              paddingBottom:
                "calc(var(--mantine-spacing-md) + var(--fl-safe-bottom))",
            },
            title: { fontSize: 18, fontWeight: 600 },
          }}
        >
          {body}
        </Drawer>
        {deleteModal}
      </>
    );
  }

  return (
    <>
      <Popover
        opened={opened}
        onChange={(value) => !value && close()}
        position="bottom-end"
        width={300}
        shadow="lg"
        radius="md"
        trapFocus
      >
        <Popover.Target>{trigger}</Popover.Target>
        <Popover.Dropdown aria-label={title} p="md">
          <Stack gap="lg">
            <div>
              <Text fw={600}>{title}</Text>
              {user && (
                <Text size="sm" c="dimmed">
                  {user.email}
                </Text>
              )}
            </div>
            {body}
          </Stack>
        </Popover.Dropdown>
      </Popover>
      {deleteModal}
    </>
  );
}

export default AccountMenu;
