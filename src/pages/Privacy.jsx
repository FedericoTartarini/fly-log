import React from "react";
import {
  Anchor,
  Divider,
  List,
  Paper,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useTranslation } from "react-i18next";
import { APP_INFO } from "../constants/MyClasses.js";

function Privacy() {
  const { t } = useTranslation("common");

  return (
    <Paper shadow="md" p="xl" radius="md">
      <title>{`${t("privacy.title")} – ${APP_INFO.APP_NAME}`}</title>
      <Stack gap="lg">
        <div>
          <Title order={1} mb="xs">
            {t("privacy.title")}
          </Title>
          <Text size="sm" c="dimmed">
            {t("privacy.updated")}
          </Text>
        </div>

        <Text>{t("privacy.intro")}</Text>

        <Divider />

        <div>
          <Title order={2} fz={20} mb="sm">
            {t("privacy.data_title")}
          </Title>
          <List spacing="xs">
            <List.Item>{t("privacy.data_account")}</List.Item>
            <List.Item>{t("privacy.data_flights")}</List.Item>
            <List.Item>{t("privacy.data_optional")}</List.Item>
            <List.Item>{t("privacy.data_analytics")}</List.Item>
          </List>
        </div>

        <Divider />

        <div>
          <Title order={2} fz={20} mb="sm">
            {t("privacy.storage_title")}
          </Title>
          <Text>{t("privacy.storage_body")}</Text>
        </div>

        <Divider />

        <div>
          <Title order={2} fz={20} mb="sm">
            {t("privacy.deletion_title")}
          </Title>
          <Text>{t("privacy.deletion_body")}</Text>
        </div>

        <Divider />

        <div>
          <Title order={2} fz={20} mb="sm">
            {t("privacy.contact_title")}
          </Title>
          <Text>
            {t("privacy.contact_body")}{" "}
            <Anchor
              href={APP_INFO.GITHUB_REPO}
              target="_blank"
              rel="noopener noreferrer"
            >
              {APP_INFO.GITHUB_REPO}
            </Anchor>
          </Text>
        </div>
      </Stack>
    </Paper>
  );
}

export default Privacy;
