const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");
const { createTransport } = require("nodemailer");

const envPath = path.resolve(__dirname, "../.env");

const readEnvFile = () => {
  try {
    if (!fs.existsSync(envPath)) {
      return { parsed: {}, raw: "" };
    }

    const raw = fs.readFileSync(envPath, "utf8");
    return {
      parsed: dotenv.parse(raw),
      raw,
    };
  } catch (error) {
    console.error("[Mail] Failed to parse .env file:", error.message);
    return { parsed: {}, raw: "" };
  }
};

const stripInlineComment = (value) => {
  let inQuotes = false;
  let quoteChar = "";

  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];

    if ((char === '"' || char === "'") && (index === 0 || value[index - 1] !== "\\")) {
      if (!inQuotes) {
        inQuotes = true;
        quoteChar = char;
      } else if (quoteChar === char) {
        inQuotes = false;
        quoteChar = "";
      }
    }

    if (char === "#" && !inQuotes) {
      return value.slice(0, index).trim();
    }
  }

  return value.trim();
};

const getLatestNonPlaceholderValue = (rawEnvText, key) => {
  if (!rawEnvText) {
    return "";
  }

  const pattern = new RegExp(`^\\s*${key}\\s*=\\s*(.*)$`);
  const lines = rawEnvText.split(/\r?\n/);
  let fallbackValue = "";

  for (const line of lines) {
    if (!line || line.trim().startsWith("#")) {
      continue;
    }

    const match = line.match(pattern);
    if (!match) {
      continue;
    }

    const cleanedValue = stripInlineComment(match[1] || "");
    const normalizedValue = cleanedValue.replace(/^['"]|['"]$/g, "").trim();

    if (!normalizedValue) {
      continue;
    }

    fallbackValue = normalizedValue;

    if (!normalizedValue.includes("<your-")) {
      return normalizedValue;
    }
  }

  return fallbackValue;
};

const getEnvValue = (key) => {
  const fileEnv = readEnvFile();
  const runtimeValue = process.env[key];
  const fileValue =
    getLatestNonPlaceholderValue(fileEnv.raw, key) ||
    fileEnv.parsed[key];

  if (fileValue && !fileValue.includes("<your-")) {
    return fileValue.trim();
  }

  if (runtimeValue) {
    return runtimeValue.trim();
  }

  return "";
};

const getMailRuntimeConfig = () => {
  return {
    user: getEnvValue("MAIL_USER"),
    pass: getEnvValue("MAIL_PASS"),
  };
};

const createMailTransport = () => {
  const config = getMailRuntimeConfig();

  return createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: {
      user: config.user,
      pass: config.pass,
    },
  });
};

const getMailConfigStatus = () => {
  const { user, pass } = getMailRuntimeConfig();
  const missingConfig = !user || !pass;

  if (missingConfig) {
    return {
      configured: false,
      reason: "MAIL_USER and MAIL_PASS must be configured before sending email",
    };
  }

  if (user.includes("<your-") || pass.includes("<your-")) {
    return {
      configured: false,
      reason: "Replace placeholder mail credentials in Backend/.env before sending email",
    };
  }

  return {
    configured: true,
    reason: null,
  };
};

const assertMailConfig = () => {
  const status = getMailConfigStatus();

  if (!status.configured) {
    throw new Error(status.reason);
  }
};

const sendMail = async (to, subject, html) => {
  try {
    assertMailConfig();
    const { user } = getMailRuntimeConfig();
    const transport = createMailTransport();

    const info = await transport.sendMail({
      from: `"QuickRide" <${user}>`,
      to,
      subject,
      html,
    });
    console.log("Email sent:", info);
    return info;
  } catch (error) {
    if (error.code === "EAUTH") {
      error.message =
        "Gmail rejected the login. Use your Gmail address and a Gmail App Password, not your normal account password.";
    }

    console.error("Error sending email:", error);
    throw error;
  }
};

module.exports = {
  getMailConfigStatus,
  getMailRuntimeConfig,
  sendMail,
};
