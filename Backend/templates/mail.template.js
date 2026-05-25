let emailTemplate = `
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>{{title}}</title>
  </head>
  <body
    style="background-color: #ffffff; color: #333; margin: 0px; padding: 0px"
  >
    <div
      style="
        max-width: 600px;
        margin: auto;
        background: #ffffff;
        padding: 30px;
        border-radius: 8px;
      "
    >
      <div style="display: flex; margin-bottom: 30px; gap: 20px">
        <img
          src="https://quick-ride-asif.vercel.app/logo-quickride.png"
          alt="QuickRide"
          style="margin: 0px auto; height: 60px"
        />
      </div>

      <h2 style="margin-top: 0">{{title}}</h2>
      <p>Hi {{name}},</p>

      <p style="text-wrap: pretty;">{{message}}</p>
      {{action_block}}
      <p style="text-wrap: pretty;">{{note}}</p>

      <div
        style="
          font-size: 13px;
          color: #777;
          margin-top: 30px;
          text-align: center;
        "
      >
        &mdash; The QuickRide Team
        <br />
        <small>
          If you have any questions or need help, feel free to reach out to our
          team at
          <a href="mailto:${process.env.MAIL_USER}" style="color: #4caf50"
            >${process.env.MAIL_USER}</a
          >
        </small>
      </div>
    </div>
  </body>
</html>

`;
const fillTemplate = (data, template = emailTemplate) => {
  let actionBlock = "";

  if (data.otp_code) {
    actionBlock = `
      <div style="margin: 20px auto; text-align: center;">
        <div
          style="
            display: inline-block;
            min-width: 180px;
            padding: 16px 24px;
            border-radius: 10px;
            background-color: #f3fff5;
            border: 1px solid #51d56b;
            color: #1f2937;
            font-size: 28px;
            font-weight: 800;
            letter-spacing: 10px;
          "
        >
          ${data.otp_code}
        </div>
      </div>
    `;
  } else if (data.cta_link) {
    actionBlock = `
      <div style="display: flex; width: 100%">
        <a
          href="${data.cta_link}"
          target="_blank"
          style="
            display: inline-block;
            text-align: center;
            margin: 10px auto;
            padding: 18px 36px;
            background-color: #51d56b;
            text-decoration: none;
            font-size: 18px;
            font-weight: bold;
            border-radius: 6px;
            color: #ffffff;
          "
        >
          ${data.cta_text || "Click Here"}
        </a>
      </div>
    `;
  }

  return template
    .replace(/{{title}}/g, data.title || "")
    .replace(/{{name}}/g, data.name || "there")
    .replace(/{{message}}/g, data.message || "")
    .replace(/{{action_block}}/g, actionBlock)
    .replace(/{{note}}/g, data.note || "");
};

module.exports = { emailTemplate, fillTemplate };
