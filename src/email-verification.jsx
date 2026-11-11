import React,{useState} from 'react';
import {ActionForm,api} from './client.jsx';
import {useLocale} from './locale.jsx';

export function ContactEmailVerification({purpose,email,onVerified}) {
  const {locale,t} = useLocale();
  const [challenge,setChallenge] = useState('');
  if (challenge) return <ActionForm key="verify" button="Verify email" onSubmit={async ({code})=>{
    const verified = await api('contact-email/verify',{data:{purpose,challenge,code}});
    onVerified(verified.email);
    setChallenge('');
  }}>
    <p>{t('Check your email for a verification code.')}</p>
    <label>{t('Verification code')}<input name="code" inputMode="numeric" pattern="[0-9]{8}" maxLength={8}
      autoComplete="one-time-code" required /></label>
    <button type="button" onClick={()=>setChallenge('')}>{t('Change email or request a new code')}</button>
  </ActionForm>;
  return <ActionForm key="send" button="Send verification code" onSubmit={async data=>{
    const issued = await api('contact-email/send',{data:{purpose,email:email||data.email,locale}});
    setChallenge(issued.challenge);
  }}>
    {!email&&<label>{t('Email address')}<input name="email" type="email" maxLength={254} autoComplete="email" required /></label>}
  </ActionForm>;
}
